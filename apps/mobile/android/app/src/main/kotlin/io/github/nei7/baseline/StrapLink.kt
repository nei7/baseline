package io.github.nei7.baseline

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.provider.Settings
import android.util.Log
import androidx.annotation.RequiresApi
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.util.UUID

/**
 * Bluetooth to a WHOOP 5.0 strap, and nothing more: it is found, connected, paired, and bytes go
 * both ways. What they mean, and what is done about it, is up to Dart (strap_talk.dart).
 * Everything here happens on the main thread, one thing at a time, as Android wants it.
 */
@SuppressLint("MissingPermission")
class StrapLink(private val context: Context, private val channel: MethodChannel) {
    /** Without a screen there is nobody to ask. */
    private val activity = context as? Activity
    private val adapter: BluetoothAdapter? = context.getSystemService(BluetoothManager::class.java)?.adapter
    private val main = Handler(Looper.getMainLooper())

    /** Whoever waits for the person to answer a question of Android. */
    private var asked: MethodChannel.Result? = null
    private var looking: ScanCallback? = null
    private val seen = mutableMapOf<String, BluetoothDevice>()

    /** The connection, with a number that tells it from those before it. */
    private var gatt: BluetoothGatt? = null
    private var number = 0

    /** Whoever waits for the one thing being done, and what ends the waiting when nothing comes. */
    private var waiting: MethodChannel.Result? = null
    private var patience: Runnable? = null

    fun answer(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "available" -> result.success(available())
            "allowed" -> result.success(allowed())
            "ask" -> ask(result)
            "switchOn" -> switchOn(result)
            "openPairings" -> {
                activity?.startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                result.success(null)
            }
            "look" -> look(result)
            "stopLooking" -> {
                stopLooking()
                result.success(null)
            }
            "connect" -> connect(call.arguments as String, result)
            else -> {
                val (link, about) = call.arguments as List<*>
                if (call.method == "close") {
                    if (link == number) close()
                    return result.success(null)
                }
                val open = gatt
                if (open == null || link != number) return result.error("lost", "There is no such connection", null)
                if (waiting != null) return result.error("lost", "Another thing is still being done", null)
                when (call.method) {
                    "pair" -> pair(open, result)
                    "listen" -> VOICES[about as Int].let { (service, voice) -> listen(open, service, voice, result) }
                    "read" -> read(open, FACTS[about as Int], result)
                    "send" -> send(open, about as ByteArray, result)
                    else -> result.notImplemented()
                }
            }
        }
    }

    // ---- the phone ----

    /** From Android 12 on an app may look for a device without knowing where the person is. */
    private fun available() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && adapter != null &&
        context.packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)

    private fun allowed() = available() && PERMISSIONS.all { context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

    private fun ask(result: MethodChannel.Result) {
        if (activity == null || !available() || allowed()) return result.success(allowed())
        // Asked twice: the earlier one stops waiting, the answer goes to the later.
        asked?.success(false)
        asked = result
        activity.requestPermissions(PERMISSIONS, PERMISSION_REQUEST)
    }

    private fun switchOn(result: MethodChannel.Result) {
        if (activity == null || !allowed() || adapter?.isEnabled == true) return result.success(adapter?.isEnabled == true)
        asked?.success(false)
        asked = result
        @Suppress("DEPRECATION")
        activity.startActivityForResult(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), SWITCH_REQUEST)
    }

    /** The person has answered one of the two questions above. */
    fun answered(request: Int) {
        if (request != PERMISSION_REQUEST && request != SWITCH_REQUEST) return
        asked?.success(if (request == PERMISSION_REQUEST) allowed() else adapter?.isEnabled == true)
        asked = null
    }

    // ---- finding it ----

    /**
     * A strap that is connected keeps quiet, also when it is this phone it is connected to (by the
     * app of the maker). So those this phone is paired with come first, and then those that call out.
     */
    private fun look(result: MethodChannel.Result) {
        val scanner = ready(result)?.bluetoothLeScanner ?: return
        stopLooking()
        adapter?.bondedDevices.orEmpty().filter { OWN_NAME.matches(it.name.orEmpty()) }.forEach { found(it) }
        val callback = object : ScanCallback() {
            override fun onScanResult(type: Int, scanned: ScanResult) = found(scanned.device, scanned.scanRecord?.deviceName)

            override fun onScanFailed(code: Int) {
                Log.w(TAG, "Looking for a strap failed: $code")
            }
        }
        looking = callback
        scanner.startScan(
            listOf(ScanFilter.Builder().setServiceUuid(ParcelUuid(SERVICE)).build()),
            ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(),
            callback,
        )
        result.success(null)
    }

    private fun found(device: BluetoothDevice, name: String? = null) {
        seen[device.address] = device
        channel.invokeMethod("found", mapOf("address" to device.address, "name" to (name ?: device.name).orEmpty()))
    }

    private fun stopLooking() {
        looking?.let { if (adapter?.isEnabled == true && allowed()) adapter.bluetoothLeScanner?.stopScan(it) }
        looking = null
    }

    /** The adapter when it may be used and is on. Otherwise [result] hears why not. */
    private fun ready(result: MethodChannel.Result): BluetoothAdapter? {
        if (!allowed()) result.error("denied", null, null) else if (adapter?.isEnabled != true) result.error("off", null, null) else return adapter
        return null
    }

    // ---- the connection ----

    private fun connect(address: String, result: MethodChannel.Result) {
        val adapter = ready(result) ?: return
        stopLooking()
        // The app without a screen and the open one are two of these in one process. The later one wins.
        holder?.close()
        holder = this
        number++
        await(result, CONNECT_MS, "away")
        gatt = deviceAt(address, adapter).connectGatt(context, false, Listener(number), BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, main)
        if (gatt == null) end("away", "Android did not connect")
    }

    /**
     * Android connects only when it knows the kind of the address, and it knows that of a strap it has
     * seen or is paired with. One whose pairing was removed may be neither. The addresses that stay
     * the same and belong to no register, like those of these straps, begin with two ones.
     */
    private fun deviceAt(address: String, adapter: BluetoothAdapter): BluetoothDevice = seen[address]
        ?: adapter.bondedDevices.orEmpty().find { it.address == address }
        ?: if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && address.take(2).toInt(16) >= 0xC0) {
            adapter.getRemoteLeDevice(address, BluetoothDevice.ADDRESS_TYPE_RANDOM)
        } else {
            adapter.getRemoteDevice(address)
        }

    /** Only the strap that was connected last is listened to. */
    private inner class Listener(private val link: Int) : BluetoothGattCallback() {
        private var opened = false

        override fun onConnectionStateChange(from: BluetoothGatt, status: Int, state: Int) {
            if (link != number) return from.close()
            if (state == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                from.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH)
                from.discoverServices()
                return
            }
            end(if (status in REFUSALS) "refused" else if (opened) "lost" else "away", "Disconnected: $status")
        }

        override fun onServicesDiscovered(from: BluetoothGatt, status: Int) {
            if (link != number) return
            if (from.getService(SERVICE) == null) return end("foreign", "No such service ($status)")
            if (!from.requestMtu(MTU)) open(from)
        }

        // Wider or not: the pieces are only longer or shorter. The strap may ask for it too, before its services are known.
        override fun onMtuChanged(from: BluetoothGatt, mtu: Int, status: Int) {
            if (link == number && !opened && from.getService(SERVICE) != null) open(from)
        }

        private fun open(from: BluetoothGatt) {
            opened = true
            done(mapOf("link" to link, "paired" to (from.device.bondState == BluetoothDevice.BOND_BONDED)))
        }

        override fun onDescriptorWrite(from: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) = came(status)

        override fun onCharacteristicWrite(from: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) = came(status)

        override fun onCharacteristicRead(from: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray, status: Int) = came(status, value)

        @Deprecated("Called before Android 13")
        @Suppress("DEPRECATION")
        override fun onCharacteristicRead(from: BluetoothGatt, characteristic: BluetoothGattCharacteristic, status: Int) = came(status, characteristic.value)

        override fun onCharacteristicChanged(from: BluetoothGatt, characteristic: BluetoothGattCharacteristic, value: ByteArray) {
            if (link == number) channel.invokeMethod("heard", listOf(link, VOICES.indexOfFirst { it.second == characteristic.uuid }, value))
        }

        @Deprecated("Called before Android 13")
        @Suppress("DEPRECATION")
        override fun onCharacteristicChanged(from: BluetoothGatt, characteristic: BluetoothGattCharacteristic) =
            onCharacteristicChanged(from, characteristic, characteristic.value.copyOf())

        private fun came(status: Int, value: ByteArray? = null) {
            if (link != number) return
            if (status == BluetoothGatt.GATT_SUCCESS) done(value) else fail(if (status in REFUSALS) "refused" else "lost", "GATT status $status")
        }
    }

    /** Android asks the person, unless the two already know each other. */
    private fun pair(open: BluetoothGatt, result: MethodChannel.Result) {
        await(result, PAIR_MS, "refused")
        if (!open.device.createBond()) return fail("refused", "Pairing did not start")
        watchPairing(open, started = false)
    }

    private fun watchPairing(open: BluetoothGatt, started: Boolean) {
        main.postDelayed({
            if (gatt != open || waiting == null) return@postDelayed
            when (open.device.bondState) {
                BluetoothDevice.BOND_BONDED -> done(null)
                BluetoothDevice.BOND_BONDING -> watchPairing(open, started = true)
                // Android needs a moment before it says that it has begun.
                else -> if (started) fail("refused", "The strap or the person said no") else watchPairing(open, started = false)
            }
        }, LOOK_AGAIN_MS)
    }

    private fun listen(open: BluetoothGatt, service: UUID, voice: UUID, result: MethodChannel.Result) {
        val characteristic = open.getService(service)?.getCharacteristic(voice)
        val switch = characteristic?.getDescriptor(NOTIFICATIONS) ?: return result.error("foreign", "It does not speak on $voice", null)
        await(result, STEP_MS, "lost")
        open.setCharacteristicNotification(characteristic, true)
        begun(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                open.writeDescriptor(switch, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) == BluetoothStatusCodes.SUCCESS
            } else {
                @Suppress("DEPRECATION")
                switch.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE) && open.writeDescriptor(switch)
            },
        )
    }

    private fun read(open: BluetoothGatt, fact: Pair<UUID, UUID>, result: MethodChannel.Result) {
        // One it does not have is nothing, and no reason to leave.
        val characteristic = open.getService(fact.first)?.getCharacteristic(fact.second) ?: return result.success(ByteArray(0))
        await(result, STEP_MS, "lost")
        begun(open.readCharacteristic(characteristic))
    }

    private fun send(open: BluetoothGatt, frame: ByteArray, result: MethodChannel.Result) {
        val characteristic = open.getService(SERVICE)?.getCharacteristic(ORDERS) ?: return result.error("foreign", "It takes no orders", null)
        await(result, STEP_MS, "lost")
        begun(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                open.writeCharacteristic(characteristic, frame, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT) == BluetoothStatusCodes.SUCCESS
            } else {
                @Suppress("DEPRECATION")
                characteristic.run {
                    writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                    setValue(frame) && open.writeCharacteristic(this)
                }
            },
        )
    }

    // ---- one thing at a time ----

    private fun await(result: MethodChannel.Result, limitMs: Long, code: String) {
        waiting = result
        // What did not answer in time would answer later, to somebody else: such a connection is of no more use.
        patience = Runnable { end(code, "No answer in $limitMs ms") }.also { main.postDelayed(it, limitMs) }
    }

    private fun begun(yes: Boolean) {
        if (!yes) fail("lost", "Android did not take it")
    }

    private fun done(value: Any?) = settle { it.success(value) }

    private fun fail(code: String, why: String) = settle { it.error(code, why, null) }

    private fun settle(how: (MethodChannel.Result) -> Unit) {
        patience?.let(main::removeCallbacks)
        patience = null
        val whom = waiting
        waiting = null
        whom?.let(how)
    }

    /** The connection is over, whoever ended it, or did not come about. */
    private fun end(code: String, why: String) {
        if (holder !== this) return
        holder = null
        val ended = number++
        gatt?.disconnect()
        gatt?.close()
        gatt = null
        fail(code, why)
        channel.invokeMethod("gone", ended)
    }

    fun close() {
        stopLooking()
        end("lost", "Closed")
    }

    companion object {
        const val CHANNEL = "baseline/strap"
        const val PERMISSION_REQUEST = 4203
        const val SWITCH_REQUEST = 4204
        private const val TAG = "StrapLink"

        @RequiresApi(Build.VERSION_CODES.S)
        private val PERMISSIONS = arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)

        /** The one that has a connection in this process: the strap has only one to give. */
        private var holder: StrapLink? = null

        /** Earlier straps speak otherwise. */
        private val OWN_NAME = Regex("WHOOP(?! 4).*", RegexOption.IGNORE_CASE)

        private fun own(number: Int) = UUID.fromString("fd4b000$number-cce1-4033-93ce-002d5875f58a")
        private fun standard(number: String) = UUID.fromString("0000$number-0000-1000-8000-00805f9b34fb")

        private val SERVICE = own(1)
        private val ORDERS = own(2)

        /** In the order of StrapVoice and StrapFact in lib/app/strap.dart. */
        private val VOICES = listOf(SERVICE to own(3), SERVICE to own(5), SERVICE to own(4), standard("180d") to standard("2a37"))
        private val FACTS = listOf(standard("180a") to standard("2a25"), standard("180a") to standard("2a26"), standard("180f") to standard("2a19"))

        private val NOTIFICATIONS = standard("2902")

        /** Pieces of 244 bytes, two to a second of the history. */
        private const val MTU = 247

        /** The strap and the phone do not trust each other: authentication, a missing key, encryption. */
        private val REFUSALS = setOf(5, 6, 8, 15, 61, 137)

        private const val CONNECT_MS = 25_000L
        private const val PAIR_MS = 60_000L
        private const val STEP_MS = 12_000L
        private const val LOOK_AGAIN_MS = 200L
    }
}

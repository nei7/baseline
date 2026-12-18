package io.github.nei7.baseline

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import org.json.JSONObject

/**
 * Why the app reads health data. Android opens it from its own question about the permissions and
 * from Health Connect, also when the app is not running or nobody is logged in. So it starts no
 * Flutter, and takes the same words the settings say it with from their file.
 */
class WhyHealth : Activity() {
    private var why: AlertDialog? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val texts = assets.open("flutter_assets/assets/i18n/pl.mobile.json").bufferedReader().use { JSONObject(it.readText()) }
        val health = texts.getJSONObject("health")
        why = AlertDialog.Builder(this)
            .setTitle(health.getString("card"))
            .setMessage(health.getString("lead") + "\n\n" + health.getString("privacy"))
            .setPositiveButton(android.R.string.ok) { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .show()
    }

    override fun onDestroy() {
        why?.dismiss()
        super.onDestroy()
    }
}

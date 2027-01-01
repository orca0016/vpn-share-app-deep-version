package ir.vpnshare.app

import android.os.Bundle
import com.getcapacitor.BridgeActivity
import ir.vpnshare.app.vpnshare.VpnSharePlugin

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(VpnSharePlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}

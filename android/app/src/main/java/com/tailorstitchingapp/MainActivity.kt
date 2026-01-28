package com.tailorstitchingapp


import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import org.devio.rn.splashscreen.SplashScreen // ✅ import SplashScreen


class MainActivity : ReactActivity() {


override fun onCreate(savedInstanceState: Bundle?) {
SplashScreen.show(this) // ✅ show splash before super.onCreate
super.onCreate(savedInstanceState)
}


override fun getMainComponentName(): String = "TailorStitchingApp"


override fun createReactActivityDelegate(): ReactActivityDelegate =
DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
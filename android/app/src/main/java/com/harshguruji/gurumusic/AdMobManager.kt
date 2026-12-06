package com.harshguruji.gurumusic

import android.app.Activity
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.webkit.WebView
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdLoader
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.appopen.AppOpenAd
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.nativead.NativeAd
import com.google.android.gms.ads.nativead.NativeAdView
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAd
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAdLoadCallback

class AdMobManager(
    private val activity: Activity,
    private val webView: WebView,
    private val bannerContainer: FrameLayout
) {
    companion object {
        private const val TAG = "GuruMusicAdMob"
        const val APP_ID = "ca-app-pub-7706204118195419~1139574156"
        const val BANNER_UNIT_ID = "ca-app-pub-7706204118195419/7658761379"
        const val INTERSTITIAL_UNIT_ID = "ca-app-pub-7706204118195419/9948002462"
        const val REWARDED_INTERSTITIAL_UNIT_ID = "ca-app-pub-7706204118195419/1480365838"
        const val REWARDED_UNIT_ID = "ca-app-pub-7706204118195419/2470013878"
        const val NATIVE_ADVANCED_UNIT_ID = "ca-app-pub-7706204118195419/3382594110"
        const val APP_OPEN_UNIT_ID = "ca-app-pub-7706204118195419/7756778389"

        private const val PREFS_NAME = "guru_music_ads_prefs"
        private const val KEY_IS_AD_FREE = "is_ad_free_user"
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var isAdFreeUser = false
    private var appOpenAd: AppOpenAd? = null
    private var appOpenShownThisSession = false
    private var interstitialAd: InterstitialAd? = null
    private var rewardedInterstitialAd: RewardedInterstitialAd? = null
    private var rewardedAd: RewardedAd? = null
    private var preloadedNativeAd: NativeAd? = null
    private var bannerView: AdView? = null
    private var lastAdError: String = ""
    private var interstitialRetryCount = 0
    private var bannerRetryCount = 0
    private lateinit var firebaseAnalytics: FirebaseAnalytics

    fun initialize() {
        firebaseAnalytics = FirebaseAnalytics.getInstance(activity)
        val prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        isAdFreeUser = prefs.getBoolean(KEY_IS_AD_FREE, false)

        if (isAdFreeUser) {
            activity.runOnUiThread {
                bannerContainer.visibility = View.GONE
            }
            return
        }

        MobileAds.initialize(activity) {
            if (!isAdFreeUser) {
                loadAndShowAppOpenAd()
                loadBannerAd()
                loadInterstitialAd()
                loadRewardedInterstitialAd()
                loadRewardedAd()
                loadNativeAd()
            }
        }
    }

    fun setAdFreeStatus(adFree: Boolean) {
        isAdFreeUser = adFree
        val prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().putBoolean(KEY_IS_AD_FREE, adFree).apply()

        activity.runOnUiThread {
            if (adFree) {
                bannerView?.destroy()
                bannerView = null
                bannerContainer.removeAllViews()
                bannerContainer.visibility = View.GONE
                appOpenAd = null
                interstitialAd = null
                rewardedInterstitialAd = null
                rewardedAd = null
                preloadedNativeAd?.destroy()
                preloadedNativeAd = null
            } else {
                MobileAds.initialize(activity) {
                    loadBannerAd()
                    loadInterstitialAd()
                    loadRewardedInterstitialAd()
                    loadRewardedAd()
                    loadNativeAd()
                }
            }
        }
    }

    fun isAdFree(): Boolean = isAdFreeUser

    private fun scheduleRetry(attempt: Int, block: () -> Unit) {
        if (isAdFreeUser || activity.isFinishing || activity.isDestroyed) return
        val delayMs = when {
            attempt <= 1 -> 5000L
            attempt == 2 -> 15000L
            else -> 30000L
        }
        mainHandler.postDelayed({
            if (!isAdFreeUser && !activity.isFinishing && !activity.isDestroyed) {
                block()
            }
        }, delayMs)
    }

    private fun loadAndShowAppOpenAd() {
        if (isAdFreeUser || appOpenShownThisSession) return
        AppOpenAd.load(
            activity,
            APP_OPEN_UNIT_ID,
            AdRequest.Builder().build(),
            object : AppOpenAd.AppOpenAdLoadCallback() {
                override fun onAdLoaded(ad: AppOpenAd) {
                    appOpenAd = ad
                    if (!isAdFreeUser && !appOpenShownThisSession && !activity.isFinishing && !activity.isDestroyed) {
                        appOpenShownThisSession = true
                        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                            override fun onAdDismissedFullScreenContent() {
                                appOpenAd = null
                            }

                            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                                appOpenAd = null
                            }
                        }
                        ad.show(activity)
                    }
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    appOpenAd = null
                    lastAdError = "AppOpen(${error.code}): ${error.message}"
                    Log.w(TAG, lastAdError)
                }
            }
        )
    }

    private fun loadBannerAd() {
        if (isAdFreeUser) return
        activity.runOnUiThread {
            bannerContainer.removeAllViews()
            val adView = AdView(activity).apply {
                adUnitId = BANNER_UNIT_ID
                setAdSize(AdSize.BANNER)
                adListener = object : AdListener() {
                    override fun onAdLoaded() {
                        bannerRetryCount = 0
                        if (!isAdFreeUser) {
                            bannerContainer.visibility = View.VISIBLE
                        }
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        bannerContainer.visibility = View.GONE
                        lastAdError = "Banner(${error.code}): ${error.message}"
                        Log.w(TAG, lastAdError)
                        bannerRetryCount++
                        if (bannerRetryCount <= 5) {
                            scheduleRetry(bannerRetryCount) { loadBannerAd() }
                        }
                    }
                }
            }
            bannerContainer.addView(adView)
            bannerView = adView
            adView.loadAd(AdRequest.Builder().build())
        }
    }

    private fun loadInterstitialAd() {
        if (isAdFreeUser) return
        InterstitialAd.load(
            activity,
            INTERSTITIAL_UNIT_ID,
            AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitialRetryCount = 0
                    interstitialAd = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    interstitialAd = null
                    lastAdError = "Interstitial(${error.code}): ${error.message}"
                    Log.w(TAG, lastAdError)
                    interstitialRetryCount++
                    if (interstitialRetryCount <= 5) {
                        scheduleRetry(interstitialRetryCount) { loadInterstitialAd() }
                    }
                }
            }
        )
    }

    private fun loadRewardedInterstitialAd() {
        if (isAdFreeUser) return
        RewardedInterstitialAd.load(
            activity,
            REWARDED_INTERSTITIAL_UNIT_ID,
            AdRequest.Builder().build(),
            object : RewardedInterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedInterstitialAd) {
                    rewardedInterstitialAd = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    rewardedInterstitialAd = null
                    lastAdError = "RewardedInterstitial(${error.code}): ${error.message}"
                    Log.w(TAG, lastAdError)
                }
            }
        )
    }

    private fun loadRewardedAd() {
        if (isAdFreeUser) return
        RewardedAd.load(
            activity,
            REWARDED_UNIT_ID,
            AdRequest.Builder().build(),
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    rewardedAd = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    rewardedAd = null
                    lastAdError = "Rewarded(${error.code}): ${error.message}"
                    Log.w(TAG, lastAdError)
                }
            }
        )
    }

    private fun loadNativeAd() {
        if (isAdFreeUser) return
        val loader = AdLoader.Builder(activity, NATIVE_ADVANCED_UNIT_ID)
            .forNativeAd { nativeAd ->
                preloadedNativeAd?.destroy()
                preloadedNativeAd = nativeAd
            }
            .build()
        loader.loadAd(AdRequest.Builder().build())
    }

    fun showInterstitialAd(): Boolean {
        if (isAdFreeUser) {
            notifyWebAdClosed()
            return true
        }
        val ad = interstitialAd
        if (ad == null) {
            loadInterstitialAd()
            // Secondary native fallback: try rewardedInterstitialAd if already loaded
            if (rewardedInterstitialAd != null) {
                return showRewardedInterstitialAd()
            }
            return false
        }
        activity.runOnUiThread {
            ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                override fun onAdDismissedFullScreenContent() {
                    interstitialAd = null
                    loadInterstitialAd()
                    notifyWebAdClosed()
                }

                override fun onAdFailedToShowFullScreenContent(error: AdError) {
                    interstitialAd = null
                    loadInterstitialAd()
                    notifyWebAdClosed()
                }
            }
            logAdEvent("ad_interstitial_shown", INTERSTITIAL_UNIT_ID)
            ad.show(activity)
        }
        return true
    }

    fun showRewardedInterstitialAd(): Boolean {
        if (isAdFreeUser) {
            notifyWebAdClosed()
            return true
        }
        val ad = rewardedInterstitialAd ?: run {
            loadRewardedInterstitialAd()
            return false
        }
        activity.runOnUiThread {
            ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                override fun onAdDismissedFullScreenContent() {
                    rewardedInterstitialAd = null
                    loadRewardedInterstitialAd()
                    notifyWebAdClosed()
                }

                override fun onAdFailedToShowFullScreenContent(error: AdError) {
                    rewardedInterstitialAd = null
                    loadRewardedInterstitialAd()
                    notifyWebAdClosed()
                }
            }
            ad.show(activity) { _ -> }
        }
        return true
    }

    fun showRewardedAd(): Boolean {
        if (isAdFreeUser) {
            notifyWebRewarded(true)
            return true
        }
        val ad = rewardedAd ?: run {
            loadRewardedAd()
            return false
        }
        var rewardEarned = false
        activity.runOnUiThread {
            ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                override fun onAdDismissedFullScreenContent() {
                    rewardedAd = null
                    loadRewardedAd()
                    notifyWebRewarded(rewardEarned)
                }

                override fun onAdFailedToShowFullScreenContent(error: AdError) {
                    rewardedAd = null
                    loadRewardedAd()
                    notifyWebRewarded(false)
                }
            }
            ad.show(activity) {
                rewardEarned = true
                logAdEvent("ad_rewarded_earned", REWARDED_UNIT_ID)
            }
        }
        return true
    }

    fun getAdDebugStatus(): String {
        val safeErr = lastAdError.replace("\"", "'")
        return """{"isAdFree":$isAdFreeUser,"interstitialReady":${interstitialAd != null},"rewardedReady":${rewardedAd != null},"bannerVisible":${bannerContainer.visibility == View.VISIBLE},"lastError":"$safeErr"}"""
    }

    fun getConfigJson(): String {
        return """
            {
              "appId": "$APP_ID",
              "banner": "$BANNER_UNIT_ID",
              "interstitial": "$INTERSTITIAL_UNIT_ID",
              "rewardedInterstitial": "$REWARDED_INTERSTITIAL_UNIT_ID",
              "rewarded": "$REWARDED_UNIT_ID",
              "nativeAdvanced": "$NATIVE_ADVANCED_UNIT_ID",
              "appOpen": "$APP_OPEN_UNIT_ID"
            }
        """.trimIndent()
    }

    private fun notifyWebAdClosed() {
        webView.post {
            webView.evaluateJavascript("window.__onGuruAdClosed && window.__onGuruAdClosed();", null)
        }
    }

    private fun notifyWebRewarded(earned: Boolean) {
        webView.post {
            webView.evaluateJavascript("window.__onGuruRewarded && window.__onGuruRewarded($earned);", null)
        }
    }

    private fun logAdEvent(eventName: String, adUnitId: String) {
        if (!::firebaseAnalytics.isInitialized) return
        val params = Bundle().apply {
            putString("ad_unit_id", adUnitId)
            putString("ad_platform", "admob_android")
        }
        firebaseAnalytics.logEvent(eventName, params)
    }

    fun showNativeAdInBannerContainer(): Boolean {
        val nativeAd = preloadedNativeAd ?: return false
        activity.runOnUiThread {
            val adView = LayoutInflater.from(activity)
                .inflate(R.layout.native_ad_banner, bannerContainer, false) as NativeAdView
            val headlineView = adView.findViewById<TextView>(R.id.ad_headline)
            val bodyView = adView.findViewById<TextView>(R.id.ad_body)
            val ctaView = adView.findViewById<Button>(R.id.ad_call_to_action)
            val iconView = adView.findViewById<ImageView>(R.id.ad_app_icon)

            headlineView.text = nativeAd.headline
            adView.headlineView = headlineView

            if (nativeAd.body != null) {
                bodyView.text = nativeAd.body
                bodyView.visibility = View.VISIBLE
                adView.bodyView = bodyView
            } else {
                bodyView.visibility = View.GONE
            }

            if (nativeAd.callToAction != null) {
                ctaView.text = nativeAd.callToAction
                ctaView.visibility = View.VISIBLE
                adView.callToActionView = ctaView
            } else {
                ctaView.visibility = View.GONE
            }

            if (nativeAd.icon != null) {
                iconView.setImageDrawable(nativeAd.icon?.drawable)
                iconView.visibility = View.VISIBLE
                adView.iconView = iconView
            } else {
                iconView.visibility = View.GONE
            }

            adView.setNativeAd(nativeAd)
            bannerContainer.removeAllViews()
            bannerContainer.addView(adView)
            bannerContainer.visibility = View.VISIBLE
        }
        return true
    }

    fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        bannerView?.destroy()
        preloadedNativeAd?.destroy()
    }
}

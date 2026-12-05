package com.harshguruji.gurumusic

import android.app.Activity
import android.content.Context
import android.view.View
import android.webkit.WebView
import android.widget.FrameLayout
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
        const val APP_ID = "ca-app-pub-7706204118195419~1139574156"
        const val BANNER_UNIT_ID = "ca-app-pub-7706204118195419/7658761379"
        const val INTERSTITIAL_UNIT_ID = "ca-app-pub-7706204118195419/9948002462"
        const val REWARDED_INTERSTITIAL_UNIT_ID = "ca-app-pub-7706204118195419/1480365838"
        const val REWARDED_UNIT_ID = "ca-app-pub-7706204118195419/2470013878"
        const val NATIVE_ADVANCED_UNIT_ID = "ca-app-pub-7706204118195419/3382594110"
        const val APP_OPEN_UNIT_ID = "ca-app-pub-7706204118195419/7756778389"

        private const val PREFS_NAME = "guru_music_ads_prefs"
        private const val KEY_FIRST_LAUNCH_DONE = "first_launch_completed"
        private const val KEY_IS_AD_FREE = "is_ad_free_user"
    }

    private var isFirstLaunchSession = false
    private var isAdFreeUser = false
    private var appOpenAd: AppOpenAd? = null
    private var appOpenShownThisSession = false
    private var interstitialAd: InterstitialAd? = null
    private var rewardedInterstitialAd: RewardedInterstitialAd? = null
    private var rewardedAd: RewardedAd? = null
    private var preloadedNativeAd: NativeAd? = null
    private var bannerView: AdView? = null

    fun initialize() {
        val prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        isAdFreeUser = prefs.getBoolean(KEY_IS_AD_FREE, false)
        val firstLaunchDone = prefs.getBoolean(KEY_FIRST_LAUNCH_DONE, false)
        if (!firstLaunchDone) {
            // Do NOT show any ad on the very first app open
            isFirstLaunchSession = true
            prefs.edit().putBoolean(KEY_FIRST_LAUNCH_DONE, true).apply()
        } else {
            isFirstLaunchSession = false
        }

        if (isAdFreeUser) {
            activity.runOnUiThread {
                bannerContainer.visibility = View.GONE
            }
            return
        }

        MobileAds.initialize(activity) {
            if (!isFirstLaunchSession && !isAdFreeUser) {
                loadAndShowAppOpenAd()
                loadBannerAd()
            }
            // Preload interstitial & rewarded ads so they are ready when 3rd song starts
            if (!isAdFreeUser) {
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
                    if (!isFirstLaunchSession) {
                        loadBannerAd()
                    }
                    loadInterstitialAd()
                    loadRewardedInterstitialAd()
                    loadRewardedAd()
                    loadNativeAd()
                }
            }
        }
    }

    fun isAdFree(): Boolean = isAdFreeUser

    private fun loadAndShowAppOpenAd() {
        if (isFirstLaunchSession || appOpenShownThisSession) return
        val request = AdRequest.Builder().build()
        AppOpenAd.load(
            activity,
            APP_OPEN_UNIT_ID,
            request,
            object : AppOpenAd.AppOpenAdLoadCallback() {
                override fun onAdLoaded(ad: AppOpenAd) {
                    appOpenAd = ad
                    if (!appOpenShownThisSession && !activity.isFinishing && !activity.isDestroyed) {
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
                }
            }
        )
    }

    private fun loadBannerAd() {
        if (isFirstLaunchSession) return
        activity.runOnUiThread {
            bannerContainer.removeAllViews()
            val adView = AdView(activity).apply {
                adUnitId = BANNER_UNIT_ID
                setAdSize(AdSize.BANNER)
                adListener = object : AdListener() {
                    override fun onAdLoaded() {
                        bannerContainer.visibility = View.VISIBLE
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        bannerContainer.visibility = View.GONE
                    }
                }
            }
            bannerContainer.addView(adView)
            bannerView = adView
            adView.loadAd(AdRequest.Builder().build())
        }
    }

    private fun loadInterstitialAd() {
        InterstitialAd.load(
            activity,
            INTERSTITIAL_UNIT_ID,
            AdRequest.Builder().build(),
            object : InterstitialAdLoadCallback() {
                override fun onAdLoaded(ad: InterstitialAd) {
                    interstitialAd = ad
                }

                override fun onAdFailedToLoad(error: LoadAdError) {
                    interstitialAd = null
                }
            }
        )
    }

    private fun loadRewardedInterstitialAd() {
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
                }
            }
        )
    }

    private fun loadRewardedAd() {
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
                }
            }
        )
    }

    private fun loadNativeAd() {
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
        val ad = interstitialAd ?: run {
            loadInterstitialAd()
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
            ad.show(activity) { _ ->
                // Reward earned
            }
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
            }
        }
        return true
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

    fun onDestroy() {
        bannerView?.destroy()
        preloadedNativeAd?.destroy()
    }
}

package com.harshguruji.gurumusic

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.view.View
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var progressBar: ProgressBar
    private lateinit var splashLayout: LinearLayout
    private lateinit var offlineLayout: LinearLayout
    private lateinit var adBannerContainer: FrameLayout
    private lateinit var adMobManager: AdMobManager

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var isAdPlayingLocked = false
    private val homeUrl = "https://music.webguruji.online/"

    inner class GuruMusicBridge {
        @JavascriptInterface
        fun shareUrl(title: String, url: String) {
            runOnUiThread {
                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, "$title — $url")
                }
                startActivity(Intent.createChooser(shareIntent, "Share via Guru Music"))
            }
        }

        @JavascriptInterface
        fun showToast(message: String) {
            runOnUiThread {
                Toast.makeText(this@MainActivity, message, Toast.LENGTH_SHORT).show()
            }
        }

        @JavascriptInterface
        fun isNativeAdSupported(): Boolean = true

        @JavascriptInterface
        fun showInterstitialAd(): Boolean {
            return if (::adMobManager.isInitialized) adMobManager.showInterstitialAd() else false
        }

        @JavascriptInterface
        fun showRewardedInterstitialAd(): Boolean {
            return if (::adMobManager.isInitialized) adMobManager.showRewardedInterstitialAd() else false
        }

        @JavascriptInterface
        fun showRewardedAd(): Boolean {
            return if (::adMobManager.isInitialized) adMobManager.showRewardedAd() else false
        }

        @JavascriptInterface
        fun setAdFreeStatus(adFree: Boolean) {
            if (::adMobManager.isInitialized) adMobManager.setAdFreeStatus(adFree)
        }

        @JavascriptInterface
        fun isAdFree(): Boolean {
            return if (::adMobManager.isInitialized) adMobManager.isAdFree() else false
        }

        @JavascriptInterface
        fun setAdPlayingLock(locked: Boolean) {
            isAdPlayingLocked = locked
        }

        @JavascriptInterface
        fun getAdDebugStatus(): String {
            return if (::adMobManager.isInitialized) adMobManager.getAdDebugStatus() else "{}"
        }

        @JavascriptInterface
        fun getAdMobConfigJson(): String {
            return if (::adMobManager.isInitialized) adMobManager.getConfigJson() else "{}"
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        filePathCallback?.onReceiveValue(uris)
        filePathCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        progressBar = findViewById(R.id.progressBar)
        splashLayout = findViewById(R.id.splashLayout)
        offlineLayout = findViewById(R.id.offlineLayout)
        adBannerContainer = findViewById(R.id.adBannerContainer)
        val retryButton: Button = findViewById(R.id.retryButton)

        adMobManager = AdMobManager(this, webView, adBannerContainer)
        adMobManager.initialize()

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            useWideViewPort = true
            loadWithOverviewMode = true
            userAgentString = userAgentString.replace("; wv)", ")").replace("Version/4.0 ", "")
        }

        webView.addJavascriptInterface(GuruMusicBridge(), "GuruMusicNative")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url?.toString() ?: return false
                val scheme = (request.url.scheme ?: "").lowercase()
                if (scheme == "upi" || scheme == "tez" || scheme == "phonepe" || scheme == "paytmmp" || scheme == "bhim") {
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        true
                    } catch (_: Exception) {
                        runOnUiThread {
                            Toast.makeText(this@MainActivity, "No UPI app found on this device.", Toast.LENGTH_SHORT).show()
                        }
                        true
                    }
                }
                val host = request.url.host ?: ""
                if (host.endsWith("music.webguruji.online") ||
                    host.endsWith("supabase.co") ||
                    host.endsWith("accounts.google.com") ||
                    host.endsWith("gstatic.com")
                ) {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                    true
                } catch (_: Exception) {
                    false
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                swipeRefresh.isRefreshing = false
                progressBar.visibility = View.GONE
                if (splashLayout.visibility == View.VISIBLE) {
                    splashLayout.animate()
                        .alpha(0f)
                        .setDuration(220)
                        .withEndAction { splashLayout.visibility = View.GONE }
                        .start()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    splashLayout.visibility = View.GONE
                    offlineLayout.visibility = View.VISIBLE
                    swipeRefresh.isRefreshing = false
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.progress = newProgress
                } else {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: return false
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    filePathCallback = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            try {
                val request = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimeType)
                    addRequestHeader("User-Agent", userAgent)
                    val filename = URLUtil.guessFileName(url, contentDisposition, mimeType)
                    setTitle(filename)
                    setDescription("Downloading from Guru Music...")
                    setNotificationVisibility(
                        DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED
                    )
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                }
                val dm = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(request)
                Toast.makeText(this, "Downloading to Downloads folder...", Toast.LENGTH_SHORT).show()
            } catch (_: Exception) {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
            }
        }

        swipeRefresh.setOnRefreshListener {
            offlineLayout.visibility = View.GONE
            webView.reload()
        }

        retryButton.setOnClickListener {
            offlineLayout.visibility = View.GONE
            webView.loadUrl(homeUrl)
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (isAdPlayingLocked) {
                    Toast.makeText(this@MainActivity, "Please wait — ad can be skipped after 15 seconds.", Toast.LENGTH_SHORT).show()
                    return
                }
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        val targetUrl = intent?.dataString?.takeIf {
            it.startsWith("https://music.webguruji.online")
        } ?: homeUrl

        if (savedInstanceState != null) {
            splashLayout.visibility = View.GONE
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(targetUrl)
        }
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.resumeTimers()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        if (::adMobManager.isInitialized) {
            adMobManager.onDestroy()
        }
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val url = intent.dataString
        if (url != null && url.startsWith("https://music.webguruji.online")) {
            webView.loadUrl(url)
        }
    }
}

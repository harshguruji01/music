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
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInAccount
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes
import com.google.android.gms.common.SignInButton
import com.google.android.gms.common.api.ApiException
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var progressBar: ProgressBar
    private lateinit var splashLayout: LinearLayout
    private lateinit var offlineLayout: LinearLayout
    private lateinit var loginLayout: LinearLayout
    private lateinit var googleSignInButton: SignInButton
    private lateinit var loginProgressBar: ProgressBar
    private lateinit var adBannerContainer: FrameLayout
    private lateinit var adMobManager: AdMobManager
    private lateinit var googleSignInClient: GoogleSignInClient

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var isAdPlayingLocked = false
    private val homeUrl = "https://music.webguruji.online/"
    private var pendingTargetUrl = homeUrl
    private var currentAccount: GoogleSignInAccount? = null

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

        @JavascriptInterface
        fun getGoogleUserJson(): String {
            val acc = currentAccount ?: GoogleSignIn.getLastSignedInAccount(this@MainActivity)
            return JSONObject().apply {
                put("signedIn", acc != null)
                put("email", acc?.email ?: "")
                put("displayName", acc?.displayName ?: "")
                put("id", acc?.id ?: "")
                put("photoUrl", acc?.photoUrl?.toString() ?: "")
            }.toString()
        }

        @JavascriptInterface
        fun signOutGoogle() {
            runOnUiThread {
                performSignOut()
            }
        }
    }

    private val googleSignInLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        setLoginLoading(false)
        val task = GoogleSignIn.getSignedInAccountFromIntent(result.data)
        try {
            val account = task.getResult(ApiException::class.java)
            onGoogleSignInSuccess(account)
        } catch (e: ApiException) {
            val message = when (e.statusCode) {
                GoogleSignInStatusCodes.SIGN_IN_CANCELLED -> "Google Sign-In cancelled."
                GoogleSignInStatusCodes.SIGN_IN_FAILED -> "Google Sign-In failed. Please try again."
                GoogleSignInStatusCodes.DEVELOPER_ERROR -> "Google Sign-In configuration error. Check SHA-1 and OAuth Client ID."
                else -> "Google Sign-In error (${e.statusCode}). Please try again."
            }
            Toast.makeText(this, message, Toast.LENGTH_LONG).show()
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
        loginLayout = findViewById(R.id.loginLayout)
        googleSignInButton = findViewById(R.id.googleSignInButton)
        loginProgressBar = findViewById(R.id.loginProgressBar)
        adBannerContainer = findViewById(R.id.adBannerContainer)
        val retryButton: Button = findViewById(R.id.retryButton)

        setupGoogleSignIn()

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
                if (loginLayout.visibility == View.VISIBLE) {
                    finish()
                    return
                }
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

        pendingTargetUrl = intent?.dataString?.takeIf {
            it.startsWith("https://music.webguruji.online")
        } ?: homeUrl

        val existingAccount = GoogleSignIn.getLastSignedInAccount(this)
        val musicAuthPrefs = getSharedPreferences("gurumusic_auth", MODE_PRIVATE)
        val wasSignedIn = musicAuthPrefs.getBoolean("google_signed_in", false)
        if (existingAccount != null || wasSignedIn) {
            currentAccount = existingAccount
            loginLayout.visibility = View.GONE
            if (existingAccount == null) {
                googleSignInClient.silentSignIn().addOnSuccessListener(this) { acc ->
                    currentAccount = acc
                }
            }
            if (savedInstanceState != null) {
                splashLayout.visibility = View.GONE
                webView.restoreState(savedInstanceState)
            } else {
                webView.loadUrl(pendingTargetUrl)
            }
        } else {
            googleSignInClient.silentSignIn()
                .addOnSuccessListener(this) { acc ->
                    onGoogleSignInSuccess(acc)
                }
                .addOnFailureListener(this) {
                    showLoginGate()
                }
        }
    }

    private fun setupGoogleSignIn() {
        val oauthJson = resources.openRawResource(R.raw.google_oauth_client)
            .bufferedReader()
            .use { it.readText() }
        val configuredClientId = JSONObject(oauthJson)
            .getJSONObject("installed")
            .getString("client_id")
        check(configuredClientId == getString(R.string.google_oauth_client_id)) {
            "OAuth client ID mismatch"
        }

        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestEmail()
            .requestProfile()
            .build()
        googleSignInClient = GoogleSignIn.getClient(this, gso)

        googleSignInButton.setSize(SignInButton.SIZE_WIDE)
        googleSignInButton.setColorScheme(SignInButton.COLOR_LIGHT)
        googleSignInButton.setOnClickListener {
            setLoginLoading(true)
            googleSignInLauncher.launch(googleSignInClient.signInIntent)
        }
    }

    private fun setLoginLoading(loading: Boolean) {
        googleSignInButton.isEnabled = !loading
        loginProgressBar.visibility = if (loading) View.VISIBLE else View.GONE
    }

    private fun showLoginGate() {
        splashLayout.visibility = View.GONE
        offlineLayout.visibility = View.GONE
        loginLayout.visibility = View.VISIBLE
    }

    private fun onGoogleSignInSuccess(account: GoogleSignInAccount) {
        currentAccount = account
        getSharedPreferences("gurumusic_auth", MODE_PRIVATE).edit()
            .putBoolean("google_signed_in", true)
            .putString("email", account.email ?: "")
            .putString("display_name", account.displayName ?: "")
            .apply()
        loginLayout.visibility = View.GONE
        splashLayout.alpha = 1f
        splashLayout.visibility = View.VISIBLE
        webView.loadUrl(pendingTargetUrl)
    }

    private fun performSignOut() {
        getSharedPreferences("gurumusic_auth", MODE_PRIVATE).edit().clear().apply()
        googleSignInClient.signOut().addOnCompleteListener(this) {
            currentAccount = null
            webView.stopLoading()
            webView.loadUrl("about:blank")
            webView.clearHistory()
            CookieManager.getInstance().removeAllCookies(null)
            CookieManager.getInstance().flush()
            showLoginGate()
        }
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        webView.resumeTimers()
        CookieManager.getInstance().flush()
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
            pendingTargetUrl = url
            val wasSignedIn = getSharedPreferences("gurumusic_auth", MODE_PRIVATE).getBoolean("google_signed_in", false)
            if (GoogleSignIn.getLastSignedInAccount(this) != null || wasSignedIn) {
                webView.loadUrl(url)
            } else {
                showLoginGate()
            }
        }
    }
}

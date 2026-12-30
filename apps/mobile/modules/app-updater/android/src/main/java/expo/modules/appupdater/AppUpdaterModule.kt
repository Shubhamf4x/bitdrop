package expo.modules.appupdater

import android.Manifest
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest

private const val FOLDER = "updates"
private const val PREFERENCES = "bitdrop.updates"
private const val DOWNLOAD_ID = "downloadId"
private const val DOWNLOAD_VERSION = "downloadVersion"
private const val NO_DOWNLOAD = -1L
private const val APK_TYPE = "application/vnd.android.package-archive"
private const val HASH_BUFFER_SIZE = 1024 * 1024
private val VERSION_PATTERN = Regex("^\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}$")

private class DownloadState(val status: Int, val bytes: Long, val reason: Int)

class AppUpdaterModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val downloads
    get() = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager

  private val preferences
    get() = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("AppUpdater")

    Constant("allowed") { canInstallPackages() }

    AsyncFunction("start") { url: String, version: String, title: String ->
      require(url.startsWith("https://")) { "Updates are only downloaded over https" }
      val target = apkFile(version)
      if (canReuse(version, target)) return@AsyncFunction

      removeAll()
      target.parentFile?.mkdirs()
      val request = DownloadManager.Request(Uri.parse(url))
        .setTitle(title)
        .setMimeType(APK_TYPE)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
        .setDestinationInExternalFilesDir(context, FOLDER, target.name)
      val id = downloads.enqueue(request)
      preferences.edit().putLong(DOWNLOAD_ID, id).putString(DOWNLOAD_VERSION, version).apply()
    }

    AsyncFunction("read") { version: String ->
      val download = findDownload(version)
      val state = when (download?.status) {
        null, DownloadManager.STATUS_FAILED -> "failed"
        DownloadManager.STATUS_SUCCESSFUL -> "done"
        else -> "running"
      }
      mapOf(
        "state" to state,
        "bytes" to (download?.bytes ?: 0L).toDouble(),
        "reason" to (download?.reason ?: 0)
      )
    }

    AsyncFunction("verify") { version: String, sha256: String ->
      val file = apkFile(version)
      val valid = file.isFile && hash(file).equals(sha256, ignoreCase = true) && isThisApp(file, version)
      if (!valid) removeAll()
      valid
    }

    AsyncFunction("install") { version: String ->
      val file = apkFile(version)
      check(file.isFile) { "The update has not been downloaded" }
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.updates", file)
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, APK_TYPE)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
    }

    AsyncFunction("clearInstalled") { currentVersion: String ->
      if (preferences.getString(DOWNLOAD_VERSION, null) == currentVersion) removeAll()
    }
  }

  private fun canInstallPackages(): Boolean {
    val info = context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_PERMISSIONS)
    return info.requestedPermissions?.contains(Manifest.permission.REQUEST_INSTALL_PACKAGES) == true
  }

  private fun folder(): File {
    val root = context.getExternalFilesDir(null) ?: throw IllegalStateException("Storage is not available")
    return File(root, FOLDER)
  }

  private fun apkFile(version: String): File {
    require(VERSION_PATTERN.matches(version)) { "Invalid release version" }
    return File(folder(), "Bitdrop-$version.apk")
  }

  private fun canReuse(version: String, target: File): Boolean = when (findDownload(version)?.status) {
    null, DownloadManager.STATUS_FAILED -> false
    DownloadManager.STATUS_SUCCESSFUL -> target.isFile
    else -> true
  }

  private fun findDownload(version: String): DownloadState? {
    if (preferences.getString(DOWNLOAD_VERSION, null) != version) return null
    val id = preferences.getLong(DOWNLOAD_ID, NO_DOWNLOAD)
    if (id == NO_DOWNLOAD) return null
    return downloads.query(DownloadManager.Query().setFilterById(id))?.use { cursor ->
      if (!cursor.moveToFirst()) return@use null
      DownloadState(
        status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)),
        bytes = cursor.getLong(
          cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
        ),
        reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
      )
    }
  }

  private fun removeAll() {
    val id = preferences.getLong(DOWNLOAD_ID, NO_DOWNLOAD)
    if (id != NO_DOWNLOAD) downloads.remove(id)
    preferences.edit().clear().apply()
    folder().listFiles()?.forEach { it.delete() }
  }

  private fun hash(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(HASH_BUFFER_SIZE)
      while (true) {
        val count = input.read(buffer)
        if (count < 0) break
        digest.update(buffer, 0, count)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun isThisApp(file: File, version: String): Boolean {
    val info = context.packageManager.getPackageArchiveInfo(file.path, 0) ?: return false
    return info.packageName == context.packageName && info.versionName == version
  }
}

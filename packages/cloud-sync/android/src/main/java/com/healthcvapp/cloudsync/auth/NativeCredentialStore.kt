package com.healthcvapp.cloudsync.auth

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal interface CredentialStore {
  fun read(scope: String): JSONObject?
  fun write(scope: String, record: JSONObject)
}

/** 凭据、接管和刷新意图同条原子加密提交；退出不删除接管事实。 */
internal class NativeCredentialStore(context: Context) : CredentialStore {
  private val directory = File(context.noBackupFilesDir, "cloud-session")

  private fun recordFile(scope: String): AtomicFile {
    val digest = MessageDigest.getInstance("SHA-256").digest(scope.toByteArray(Charsets.UTF_8))
    val name = digest.joinToString("") { "%02x".format(it) }
    check(directory.isDirectory || directory.mkdirs())
    return AtomicFile(File(directory, "$name.bin"))
  }

  private fun key(): SecretKey {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
      init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setRandomizedEncryptionRequired(true).build())
    }.generateKey()
  }

  override fun read(scope: String): JSONObject? {
    val file = recordFile(scope)
    if (!file.baseFile.exists() && !File(file.baseFile.path + ".bak").exists()) return null
    val bytes = file.openRead().use { it.readBytes() }
    require(bytes.size > 29 && bytes[0] == 1.toByte())
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 1, 12))
    cipher.updateAAD(scope.toByteArray(Charsets.UTF_8))
    return JSONObject(String(cipher.doFinal(bytes, 13, bytes.size - 13), Charsets.UTF_8))
  }

  override fun write(scope: String, record: JSONObject) {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key())
    cipher.updateAAD(scope.toByteArray(Charsets.UTF_8))
    val encrypted = cipher.doFinal(record.toString().toByteArray(Charsets.UTF_8))
    val file = recordFile(scope)
    val output = file.startWrite()
    try {
      output.write(1)
      output.write(cipher.iv)
      output.write(encrypted)
      file.finishWrite(output)
    } catch (error: Throwable) {
      file.failWrite(output)
      throw error
    }
  }

  private companion object { const val ALIAS = "healthcv.cloud.session.v1" }
}

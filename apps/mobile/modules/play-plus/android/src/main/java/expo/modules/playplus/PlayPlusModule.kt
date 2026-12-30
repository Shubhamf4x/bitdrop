package expo.modules.playplus

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingClient.ProductType
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PlayPlusModule : Module() {
  private var client: BillingClient? = null
  private var product: ProductDetails? = null

  override fun definition() = ModuleDefinition {
    Name("PlayPlus")

    Events(EVENT_CHANGED)

    AsyncFunction("read") { promise: Promise ->
      connect { client, result ->
        if (client == null) promise.resolve(failure(result))
        else queryPurchases(client) { status ->
          queryProduct(client) { offer -> promise.resolve(status + offer) }
        }
      }
    }

    AsyncFunction("buy") { promise: Promise ->
      val details = product
      val activity = appContext.currentActivity
      val current = client
      if (details == null || activity == null || current == null) {
        promise.reject(CodedException("PLUS_UNAVAILABLE", "Plus cannot be bought right now", null))
      } else {
        val item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details)
        details.oneTimePurchaseOfferDetails?.offerToken?.let { item.setOfferToken(it) }
        val params = BillingFlowParams.newBuilder()
          .setProductDetailsParamsList(listOf(item.build()))
          .build()
        val result = current.launchBillingFlow(activity, params)
        if (result.responseCode == BillingResponseCode.OK) promise.resolve(null)
        else promise.reject(CodedException("PLUS_FAILED", result.debugMessage, null))
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("setIcon") { name: String ->
      setIcon(name)
    }

    OnDestroy {
      client?.endConnection()
      client = null
    }
  }

  private fun requireContext(): Context =
    appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun billingClient(): BillingClient = client ?: BillingClient.newBuilder(requireContext())
    .setListener { result, purchases -> onPurchases(result, purchases.orEmpty()) }
    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
    .enableAutoServiceReconnection()
    .build()
    .also { client = it }

  private fun connect(onReady: (BillingClient?, BillingResult?) -> Unit) {
    val current = billingClient()
    if (current.isReady) {
      onReady(current, null)
      return
    }
    var answered = false
    current.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(result: BillingResult) {
        if (answered) return
        answered = true
        onReady(current.takeIf { result.responseCode == BillingResponseCode.OK }, result)
      }

      override fun onBillingServiceDisconnected() {
        if (answered) return
        answered = true
        onReady(null, null)
      }
    })
  }

  private fun queryPurchases(client: BillingClient, onDone: (Map<String, Any?>) -> Unit) {
    val params = QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build()
    client.queryPurchasesAsync(params) { result, purchases ->
      if (result.responseCode == BillingResponseCode.OK) onDone(describe(purchases))
      else onDone(failure(result))
    }
  }

  private fun queryProduct(client: BillingClient, onDone: (Map<String, Any?>) -> Unit) {
    val item = QueryProductDetailsParams.Product.newBuilder()
      .setProductId(PRODUCT_ID)
      .setProductType(ProductType.INAPP)
      .build()
    val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(item)).build()
    client.queryProductDetailsAsync(params) { result, found ->
      if (result.responseCode != BillingResponseCode.OK) {
        onDone(emptyMap())
      } else {
        product = found.productDetailsList.firstOrNull { it.productId == PRODUCT_ID }
        val price = product?.oneTimePurchaseOfferDetails?.formattedPrice
        onDone(mapOf("offered" to (price != null), "price" to price))
      }
    }
  }

  private fun onPurchases(result: BillingResult, purchases: List<Purchase>) {
    when (result.responseCode) {
      BillingResponseCode.OK -> sendEvent(EVENT_CHANGED, describe(purchases))
      BillingResponseCode.ITEM_ALREADY_OWNED -> connect { client, _ ->
        if (client != null) queryPurchases(client) { sendEvent(EVENT_CHANGED, it) }
      }
      BillingResponseCode.USER_CANCELED -> sendEvent(EVENT_CHANGED, mapOf("cancelled" to true))
      else -> sendEvent(EVENT_CHANGED, failure(result))
    }
  }

  private fun describe(purchases: List<Purchase>): Map<String, Any?> {
    val plus = purchases.filter { PRODUCT_ID in it.products }
    val owned = plus.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }
    owned.filterNot { it.isAcknowledged }.forEach { acknowledge(it) }
    return mapOf(
      "owned" to owned.isNotEmpty(),
      "pending" to plus.any { it.purchaseState == Purchase.PurchaseState.PENDING }
    )
  }

  private fun acknowledge(purchase: Purchase) {
    val params = AcknowledgePurchaseParams.newBuilder()
      .setPurchaseToken(purchase.purchaseToken)
      .build()
    client?.acknowledgePurchase(params) {}
  }

  private fun failure(result: BillingResult?): Map<String, Any?> =
    mapOf("failed" to true, "code" to result?.responseCode)

  private fun setIcon(name: String) {
    if (name !in ICONS) throw IllegalArgumentException("Unknown icon: $name")
    val context = requireContext()
    val order = listOf(name) + ICONS.filter { it != name }
    for (icon in order) {
      val component = ComponentName(context.packageName, "$ICON_PREFIX$icon")
      val state = if (icon == name) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
      else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
      if (context.packageManager.getComponentEnabledSetting(component) != state) {
        context.packageManager.setComponentEnabledSetting(
          component,
          state,
          PackageManager.DONT_KILL_APP
        )
      }
    }
  }

  private companion object {
    const val EVENT_CHANGED = "onChanged"
    const val PRODUCT_ID = "plus"
    const val ICON_PREFIX = "com.bitdrop.app.icon."
    val ICONS = listOf("violet", "ocean", "forest", "ember", "rose")
  }
}

// Price source for the paid /quote service: free CoinGecko public API
// (no key). Falls back to a cached/static value if CoinGecko is unreachable.
let cache = { price: null, at: 0 };

export async function getHbarPriceUsd() {
  if (Date.now() - cache.at < 60_000 && cache.price) return cache.price;
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=hedera-hashgraph&vs_currencies=usd",
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) throw new Error(`coingecko ${res.status}`);
    const json = await res.json();
    const price = json?.["hedera-hashgraph"]?.usd;
    if (typeof price !== "number") throw new Error("no price in response");
    cache = { price, at: Date.now() };
    return price;
  } catch (err) {
    if (cache.price) return cache.price;
    throw new Error(`price unavailable: ${err.message}`);
  }
}

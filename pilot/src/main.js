import { verifyProof } from "../../src/lib/serviceProof";
import { checkSettlement } from "../../src/lib/settlement";
import { examples, rank, parseScore } from "../../src/lib/compare";
import { scoreEvidence } from "../../src/lib/score";
import { seeds } from "../../src/lib/seedData";
import { evidenceHashOf } from "../../src/lib/evidenceDoc";
const pin = {
  agentId: "42",
  capability: "Solidity Audit",
  payer: "0xf082AB6E4CA8e83eB2499Ffc5a2523Fbd33b0b08",
  recipient: "0x86238A1b3a3c68ffcBC3e7fEA71c2a6212A1BA39",
  hash: "0x5e6d3b0bd166bbddde5fe4e169c97692de72d71afaff33baf177d15167e39f0a",
  nonce: "0xf564de4d56c6c506e300e549f6378605494ed09eebbadeec46ca65fe8dd32e96",
};
const signer = "0x542c50b72eda8AF4fDB82C74302ddFB272d4C86B";
import { record, read, save, sent } from "./activity.js";
const $ = (id) => document.getElementById(id);
const choose = (tr, en) => (lang === "tr" ? tr : en);
const t = (s) => choose(...s.split("|"));
const param = new URLSearchParams(location.search).get("lang");
const valid = (x) => ["tr", "en"].includes(x);
let lang = valid(param)
  ? param
  : valid(read("lang"))
    ? read("lang")
    : navigator.language.toLowerCase().startsWith("tr")
      ? "tr"
      : "en";
const add = (root, tag, str) => {
  let x = document.createElement(tag);
  x.textContent = str;
  root.append(x);
  return x;
};
const translations = [
  "Arc üzerindeki dört döviz platformunun karşılaştırması",
  "USDC/EURC havuzları için likidite raporu",
  "İkinci katman ağlarında ERC-8004 kullanımı",
  "x402 ödemelerinin ağ üzerindeki akışı",
  "Kasa kodundaki bir yeniden giriş riski gözden kaçtı",
  "Karşı taraf bulgulara itiraz etti",
  "Next.js için x402 ödeme katmanı geliştirdi",
  "Arc ağ ücretleri için Viem ve wagmi bağlantıları",
  "Arc test ağının kopyası için otomatik testler",
  "ERC-8183 emanet sözleşmesini inceledi",
  "Önceki çalışmalar eksik, inceleme yüzeysel",
  "Arc üzerindeki kredi piyasasını denetledi",
  "İmzanın tekrar kullanımını önleyen düzeltmeyi doğruladı",
  "Yetki denetiminde iki yüksek risk buldu",
  "FxEscrow işlem maliyetlerini ve kurallarını inceledi",
  "Örnek test ve düzeltme önerisi",
  "Yönteme itiraz edildi",
  "Kısa piyasa notu",
  "Küçük bir betik katkısı",
];
function compare(selected) {
  const menu = $("task"),
    rows = rank(examples(seeds, menu.value));
  $("rank").replaceChildren();
  const agent = choose("Ajan", "Agent");
  for (const row of rows) {
    const title = agent + " #" + row.agent.agentId;
    const btn = add($("rank"), "button", title);
    btn.dataset.agent = row.agent.agentId;
    add(btn, "b", row.score + "/100");
    const conf = {
      none: "Veri yok",
      low: "Düşük güven",
      medium: "Orta güven",
      high: "Yüksek güven",
    }[row.confidence];
    add(
      btn,
      "span",
      choose(conf, row.confidence + " confidence") +
        " · " +
        row.counts.evidence +
        choose(" kayıt", " records"),
    );
    btn.onclick = () => {
      for (const other of $("rank").children)
        other.setAttribute("aria-pressed", String(btn === other));
      $("jobs").replaceChildren();
      add($("jobs"), "h3", title + " · " + menu.selectedOptions[0].textContent);
      if (!row.evidence.length)
        add(
          $("jobs"),
          "p",
          choose("Bu görev için kayıt yok.", "No evidence for this task."),
        );
      for (const e of row.evidence)
        add(
          $("jobs"),
          "p",
          choose(
            {
              Success: "Başarılı",
              Failure: "Başarısız",
              Disputed: "İtiraz var",
            }[e.outcome] +
              " · " +
              translations[e.id - 1],
            e.outcome + " · " + e.description,
          ),
        );
    };
  }
  (
    [...$("rank").children].find((b) => b.dataset.agent === selected) ||
    $("rank").firstChild
  ).click();
}
const steps = [
  [
    "İmza|Signature",
    "Makbuzu düzenleyen hizmetin imzasını kontrol ederiz.|Check the signature of the service that issued the receipt.",
    "Orijinal makbuzun imzası geçerli.|The signature on the original receipt is valid.",
  ],
  [
    "Puan|Score",
    "Dört örnek iş kaydından puanı yeniden hesaplarız.|Recalculate the score from four sample jobs.",
    "62/100 puanı yeniden hesapladık. Dört kayıt da eşleşti.|The score is 62/100. All four records match.",
  ],
  [
    "Değişiklik testi|Edit test",
    "Kopyada sadece 62’yi 63 yaparız.|Change just one digit in the copy, from 62 to 63.",
    "63 yazan kopya reddedildi. Orijinal değişmedi.|The copy showing 63 was rejected. The original is unchanged.",
  ],
  [
    "Ödeme|Payment",
    "Arc’ta daha önce yapılan ödemeyi kontrol ederiz.|Look up the previous payment on Arc Testnet.",
    "79.847.225 numaralı blokta 0,01 test USDC doğrulandı.|0.01 test USDC verified in block 79,847,225.",
  ],
];
const messages = {
  ready:
    "Tek tuşla makbuzu kontrol et. Puanı yalnızca kopyada değiştireceğiz.|One click checks the receipt. Only the copy will be edited.",
  busy: "Kontrol sürüyor. Bu sırada yeni bir ödeme yapılmaz.|Checking the receipt. No new payment is being made.",
  done: "Test tamamlandı. 62 puanlı makbuz ödemeyle eşleşti. 63 puanlı kopyadaki değişiklik yakalandı.|Test complete. The payment matches the original score of 62. The change to 63 was detected.",
  offline:
    "Puan ve imza kontrolleri geçti. Arc ağına şu an ulaşılamadığı için ödemeyi doğrulayamadık. Tekrar deneyebilirsin.|Local checks passed. We could not reach Arc to verify the payment. Try again.",
  missing:
    "İmza ve puan doğrulandı ancak işlem kaydı ağda bulunamadı.|The signature and score checked out, but the network did not return the transaction.",
  mismatch:
    "Ödeme makbuzla eşleşmedi. Ayrıntıları kontrol et.|The payment did not match the receipt. Check the details.",
  network:
    "Makbuz yüklenemedi. Bağlantını kontrol edip yeniden dene.|Could not load the receipt. Check your connection and retry.",
  error:
    "Kontrol başarısız oldu. Makbuzu doğrulanmış kabul etme.|The check failed. Treat the receipt as unverified.",
};
let result = "ready",
  status = ["wait", "wait", "wait", "wait"],
  vote = "idle",
  totals,
  metricsDown = false;
function renderStats() {
  const v = totals;
  if (v) {
    $("visits").textContent = v.visit;
    $("completions").textContent = v.complete;
    $("votes").textContent = v.clear + v.problem + v.unclear;
  }
  $("summary").textContent = metricsDown
    ? choose(
        "Sayaçlara şu an ulaşılamıyor.",
        "Counters are unavailable right now.",
      )
    : v
      ? choose("Anladım", "Clear") +
        " " +
        v.clear +
        "   ·   " +
        choose("Kafam karıştı", "Confusing") +
        " " +
        v.unclear +
        "   ·   " +
        choose("Hata aldım", "Problem") +
        " " +
        v.problem
      : "";
}
async function report(action) {
  try {
    await record(action, (v) => {
      totals = v;
      metricsDown = false;
      renderStats();
    });
    return true;
  } catch {
    metricsDown = true;
    renderStats();
    return false;
  }
}
function feedback() {
  const voted = vote === "saved" || sent("feedback");
  $("feedback").hidden = voted;
  for (const b of $("feedback").children) b.disabled = vote === "pending";
  $("thanks").textContent = voted
    ? choose(
        "Teşekkürler! Bugünkü yanıtın kaydedildi.",
        "Thank you! Your response for today was recorded.",
      )
    : vote === "error"
      ? choose(
          "Yanıt kaydedilemedi. Yeniden dene.",
          "Could not save your response. Try again.",
        )
      : vote === "pending"
        ? choose("Kaydediliyor…", "Saving…")
        : choose(
            "İsteğe bağlı. Yalnızca seçimin sayılır.",
            "Optional. Only your choice is counted.",
          );
}
function render() {
  const busy = result === "busy";
  $("go").disabled = busy;
  $("go").textContent = busy
    ? choose("Kontrol ediliyor…", "Checking…")
    : result === "ready"
      ? choose("Testi başlat →", "Run the test →")
      : choose("Yeniden dene ↻", "Run again ↻");
  $("lead").textContent = t(messages[result]);
  $("lead").className =
    result === "done" ? "good" : busy || result === "ready" ? "" : "warn";
  $("progress").textContent =
    status.filter((s) => s === "pass").length + " / 4";
  $("steps").replaceChildren();
  status.forEach((s, i) => {
    const li = add($("steps"), "li", "");
    li.className = s;
    li.dataset.n = String(i + 1);
    const box = add(li, "div", "");
    add(box, "b", t(steps[i][0]));
    add(
      box,
      "span",
      s === "pass"
        ? t(steps[i][2])
        : s === "busy"
          ? choose("Kontrol ediliyor…", "Checking…")
          : s === "error"
            ? choose("Doğrulanamadı", "Not verified")
            : s === "skip"
              ? choose("Atlandı", "Skipped")
              : t(steps[i][1]),
    );
  });
  for (const [id, i, label] of [
    ["seal", 0, "✓ İmza geçerli|✓ Valid signature"],
    ["fake", 2, "✕ Reddedildi|✕ Rejected"],
  ]) {
    $(id).className = status[i];
    $(id).textContent =
      status[i] === "pass"
        ? t(label)
        : status[i] === "error"
          ? choose("Hata", "Error")
          : choose("Bekliyor", "Pending");
  }
  $("respond").hidden = busy || result === "ready";
  feedback();
}
function translate() {
  document.documentElement.lang = lang;
  document.title = choose(
    "ProofGraph | İmzalı puanı kontrol et",
    "ProofGraph | Verify a signed AI score",
  );
  for (const node of document.querySelectorAll("[data-t]"))
    node.textContent = t(node.dataset.t);
  for (const id of ["tr", "en"])
    $(id).setAttribute("aria-pressed", String(id === lang));
  $("facts").replaceChildren();
  for (const [name, value] of [
    ["İşlem|Transaction", pin.hash],
    ["Makbuzu imzalayan|Receipt signer", signer],
    ["Alıcı|Buyer", pin.payer],
    ["Satıcı|Seller", pin.recipient],
    ["Yetki kodu|Authorization nonce", pin.nonce],
    [
      "Yanıt özeti|Response digest",
      "0x5a02d125e71ca1b8dac7bde202a68a79bd3caf3f4d94e6d3a54b31b290f4a86f",
    ],
  ]) {
    add($("facts"), "dt", t(name));
    add($("facts"), "dd", value);
  }
  const video = document.querySelector("video");
  video.setAttribute(
    "aria-label",
    choose("ProofGraph tanıtımı", "ProofGraph walkthrough"),
  );
  if (video.textTracks[0])
    video.textTracks[0].mode = lang === "tr" ? "showing" : "disabled";
  compare($("rank").querySelector("[aria-pressed=true]")?.dataset.agent);
  render();
  renderStats();
}
const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
async function stage(i) {
  status[i] = "busy";
  render();
  if (motion()) await new Promise((done) => setTimeout(done, 460));
}
async function run() {
  if (statsOnly) {
    statsOnly = false;
    void report("visit");
  }
  if (result === "busy") return;
  result = "busy";
  status = steps.map(() => "wait");
  render();
  const box = $("test");
  if (
    box.getBoundingClientRect().top > innerHeight * 0.34 ||
    box.getBoundingClientRect().top < 0
  )
    box.scrollIntoView({ behavior: motion() ? "smooth" : "instant" });
  let fail = "network";
  try {
    await stage(0);
    const response = await fetch("/receipt.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error();
    const proof = await response.json();
    fail = "error";
    const verified = await verifyProof(proof, signer, "testnet", pin);
    status[0] = "pass";
    await stage(1);
    const body = JSON.parse(proof.body);
    parseScore(body, pin.agentId, pin.capability);
    const checked = scoreEvidence(
      body.evidence.map((e) => ({ ...e, performedAt: e.performedAt ?? e.at })),
      { now: body.computedAt, erc8004Signal: body.erc8004.signal },
    );
    if (
      checked.score !== 62 ||
      body.score !== 62 ||
      body.evidence.length !== 4 ||
      new Set(body.evidence.map((e) => e.id)).size !== 4 ||
      !body.evidence.every(
        (e) => evidenceHashOf(seeds[e.id - 1]) === e.evidenceHash,
      )
    )
      throw Error();
    status[1] = "pass";
    await stage(2);
    const copy = {
      ...proof,
      body: proof.body.replace(/"score":\s*62\b/, '"score": 63'),
    };
    if (JSON.parse(copy.body).score !== 63) throw Error();
    let rejected = false;
    try {
      await verifyProof(copy, signer, "testnet", pin);
    } catch (e) {
      if (e.message === "Signature mismatch") rejected = true;
    }
    if (!rejected) throw Error();
    status[2] = "pass";
    await stage(3);
    fail = "offline";
    const arc = await checkSettlement(verified.payment);
    if (arc.state !== "matched" || arc.block !== "79847225") {
      fail =
        arc.state === "unavailable"
          ? "offline"
          : arc.state === "missing"
            ? "missing"
            : "mismatch";
      throw Error();
    }
    status[3] = "pass";
    result = "done";
    void report("complete");
  } catch {
    result = fail;
    status = status.map((s) =>
      s === "busy" ? "error" : s === "wait" ? "skip" : s,
    );
  }
  render();
}
for (const id of ["tr", "en"])
  $(id).onclick = () => {
    lang = id;
    save("lang", lang);
    const url = new URL(location.href);
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);
    translate();
  };
$("go").onclick = $("retry").onclick = run;
$("task").onchange = () => compare();
for (const button of $("feedback").children)
  button.onclick = async () => {
    if (vote === "pending" || sent("feedback")) return;
    vote = "pending";
    feedback();
    vote = (await report(button.dataset.action)) ? "saved" : "error";
    feedback();
  };
translate();
let statsOnly = location.hash === "#stats";
function visit() {
  if (document.visibilityState === "visible") {
    document.removeEventListener("visibilitychange", visit);
    void report(statsOnly ? "stats" : "visit");
  }
}
document.addEventListener("visibilitychange", visit);
visit();
window.addEventListener("hashchange", () => {
  if (statsOnly && location.hash !== "#stats") {
    statsOnly = false;
    visit();
  }
});

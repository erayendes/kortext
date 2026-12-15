# Değişiklik günlüğü

🇬🇧 [For English press 9](../CHANGELOG.md)

## [Unreleased]

## [3.5.2] — 2026-12-15

- **İlk çalıştırmadaki telemetri bilgisi kaldırıldı.** Kortext ilk çalıştırmada artık terminale bu bilgiyi
  yazmıyor. Ne toplandığı ve nasıl kapatılacağı README'de anlatılıyor.

## [3.5.1] — 2026-12-11

- **Menü çubuğu uygulaması geri geldi.** 3.5.0 sürümünde uygulama yoktu. Bu sürüm 3.5.0 ile aynı,
  ancak uygulamayı da içeriyor. Uygulama artık çökme raporlarını Firebase üzerinden gönderiyor ve
  Kortext'teki telemetri ayarına bağlı çalışıyor.

## [3.5.0] — 2026-12-11

- **Kortext artık anonim kullanım istatistikleri topluyor.** Sürümü, hangi ajan CLI'ının
  çalıştığını, her analiz adımının adını, ne kadar sürdüğünü (süre aralıkları halinde) ve neden
  yarıda kaldığını, onayları ve panelde açılan ekranları kaydeder. Proje adlarını, klasör
  yollarını, brief'i, belgeleri ve ajanın yazdıklarını hiç kaydetmez. İlk çalıştırmada bununla
  ilgili tek satırlık bir bilgi yazdırılır. Kapatmak için Kortext'i `KORTEXT_TELEMETRY=0` ya da
  `DO_NOT_TRACK=1` ile başlatın; CI'da ve git deposundan çalışırken de kapalıdır. Panel, Google
  Analytics betiğini yalnızca telemetri açıkken yükler. Menü çubuğu uygulaması da çökmeleri Firebase
  üzerinden bildirir ve bu ayara uyar. Ayrıntılar
  [Telemetri](https://github.com/erayendes/kortext/blob/main/docs/tr/README.md#telemetri)
  bölümünde.

## [3.4.4] — 2026-11-20

- **Brief'teki notlar uygulanabiliyor.** Brief'i hiçbir ajan yazmadığı için satırlarına düşülen
  not bir yere gitmiyor, **Apply** gri kalıyordu. Artık Apply'a basınca ajan notlarınızın
  istediği değişikliğin taslağını yazıyor; taslak editörde açılıyor ve siz kaydedene kadar hiçbir
  şey değişmiyor.
- **Antigravity'de Orchestrator (Argon) var.** Artık Google AI Pro planının listesinde: planı
  ve kontrolü Gemini 4 Argon yapıyor, işi Gemini 4 Hydrogen. Efor seviyesi almadığı için panel
  onun için seviye göstermiyor.
- **Antigravity'de Gemini 4 Carbon ve Orchestrator (Carbon) var.** İkisi Google AI Ultra planında;
  panel onları Antigravity cevap vermeden önce de gösteriyor, Pro hesabın kendi cevabı onları
  listeden çıkarıyor.

## [3.4.3] — 2026-11-13

- **Antigravity'de Gemini 4 Hydrogen var.** Artık Google AI Pro planının listesinde; dördüncü
  seviyesi Extra (`xhigh`) ile birlikte. Panel onu Antigravity cevap vermeden önce de gösteriyor.
- **Codex'te GPT-6.1 Terra var.** `gpt-6.1-terra` artık Codex'in kendi listesinde; panel onu
  Codex cevap vermeden önce de gösteriyor.
- **Claude'da `fable` artık Fable 5.2.** Panel bu adın çalıştırdığı modeli doğru gösteriyor;
  CLI'ın varsayılan eforu Fable dahil her Claude modelinde `medium`.

## [3.4.2] — 2026-10-20

- **Promptların kendi dosyası var.** `EXPERIENCE.md` artık yalnızca brief; promptlar
  `PROMPTS.md`'de. `EXPERIENCE.md`'yi onayladığınızda zincir onu kendiliğinden yazıyor — yine tek
  basış. Ana prompt, tasarım yapay zekâsına bölüm promptlarının tek tek geleceğini, her birini
  bitirince bitirdiğini söyleyip sıradakini istemesini söylüyor. Çekmecedeki *Prompts* artık
  `PROMPTS.md`'de.
- **İçinde SQL olan diyagramlar çiziliyor.** Bir sıra diyagramındaki mesajda geçen noktalı virgül
  (`BEGIN; COMMIT;`) bütün diyagramı bozuyordu; diyagram kod olarak görünüyor, Mermaid'in hata
  resmi de sayfanın altına yığılıyordu. Artık bu diyagramlar çiziliyor; yine de çizilemeyen bir
  diyagram nedenini kodunun altında söylüyor ve arkasında bir şey bırakmıyor.
- **Tek satırda yazılmış uyarı da uyarı.** `> [!WARNING] Metin` artık içinde işaretin göründüğü bir
  alıntı olarak değil, uyarı kutusu olarak görünüyor.
- **Düzenleme ekranı bütün çekmeceyi kullanıyor**, pencerenin sabit bir parçasını değil.
- **Henüz kimsenin bilemeyeceği şey öyle yazılıyor.** `ENVIRONMENT.md`'deki repo, alan adı, canlı
  adres ve veritabanı satırları *[to be filled by prime]* olarak kalıyor, Approve da belgeyi bu
  yüzden reddediyordu. Ajan artık girdilerde varsa değeri, yoksa *Not decided yet — set during the
  build* yazıyor; `AGENTS.md` de kodu yazan ajana bu satırları değerler ortaya çıkınca doldurmasını
  söylüyor.

- **Kendi model listeniz.** Codex ve Antigravity'ye hangi modelleri sunduğu soruluyor; seçici,
  Kortext'e yazılmış bir liste yerine planınızda ne varsa onu gösteriyor — Enterprise'da
  Gemini 3.1 Pro ve sonradan eklenen her şey.
- **Claude: Opus artık düz Opus.** Opus 5.5'in bağlamı zaten 1M; *Opus (1M context)* artık *Opus*.
  Seçici `high` seviyesine artık varsayılan demiyor: Opus, Sonnet ve Haiku 5.5'te varsayılan
  `medium`, Fable'da `high`.
- **Antigravity: Google AI Pro'da Gemini 4 Argon.** Google artık onu Ultra'nın yanında Pro'ya da
  veriyor (deneme sürümünde değil); seçici, Antigravity cevap vermeden de onu ilk sırada gösteriyor.

- **Fiyatlar fiyat olarak görünüyor.** Bir satırdaki iki dolar tutarı (`$0,10 … $0,50`)
  aradaki sözcükleri formüle çeviriyordu: dolar işaretleri kayboluyor, metin kod yazısına
  dönüyordu. Artık düz metin olarak kalıyor.
- **Brief kapısı ile başlık aynı şeyi söylüyor.** Brief'te açık sorular varken başlık cevap
  gerektiğini söylüyor, buton da **Start** yerine **Check again** oluyor. Brief'in **Edit**
  butonu artık ⋯ menüsünde değil, görünür yerde.
- **Henüz yazılmamış belge nedenini söylüyor.** Sırada bekleyen, yazılmakta olan ya da isteğe
  bağlı bir belge açılınca boş bir panel çıkıyordu; artık neyi beklediğini söylüyor.
- **Okuması ve tıklaması daha kolay.** Gri yazılar iki temada da koyulaştı. Küçük kontrollerin
  (kaydırıcı noktaları, *Hide this*, açma/kapama düğmesi) tıklama alanı büyüdü. **Add project**
  formundaki alanların etiketi var. Belge çekmecesi ve motor seçici klavye odağını alıyor ve
  kapanınca geri veriyor.
- **Durumlar daha net.** *waiting*, belge sizi bekliyorsa **your turn**, sırasını bekliyorsa
  **queued** olarak görünüyor. Başarısız yazım çekmecede de kırmızı. Belgeleri yazılmaya başlamış
  duraklatılmış bir proje **Start** değil **Continue** diyor.
- **Açılışta yanıp sönme yok.** Bir bağlantıdan proje açılınca önce proje listesi görünmüyor; dar
  ekranda da alt çubuk ekranın dışına taşmıyor.

## [3.4.1] — 2026-10-13

- **Ajanın etrafında bir sınır.** Claude artık bütün izin sorularını atlayarak çalışmıyor: proje
  klasörünün dışına yazamaz ve internete çıkamaz (arama açık). Antigravity'nin komutları artık dosya
  değiştiremez; belgeyi kendi aracıyla yazar. Codex zaten yalnız proje klasörüne yazıyordu.
  Kılavuzdaki bölümün adı artık *Güvendiğiniz projeleri ekleyin*; **Add project** de klasörü
  seçtiğiniz yerde aynı uyarıyı veriyor.

## [3.4.0] — 2026-10-13

- **Kortext yalnız size cevap verir.** Panelin artık bir anahtarı var; yalnız sizin kullanıcınızın
  okuyabildiği bir dosyada duruyor. `kortext` ve menü çubuğu uygulaması paneli açarken onu
  tarayıcınıza verir; aynı Mac'teki başka bir hesap ya da ağa erişip dosyalarınıza erişemeyen bir
  uygulama artık ajan başlatamaz. Anahtarı hiç almamış bir tarayıcıya adresi elle yazarsanız,
  Kortext'i nereden açacağınızı söyleyen bir sayfa çıkar. **Menü çubuğu uygulamasını Kortext'le
  birlikte güncelleyin** — eski uygulama yeni sunucuyla konuşamaz.
- **Güncel modeller.** Claude: Opus 5.5, Sonnet 5.5, Haiku 5.5. Codex: GPT-6.1-Sol, GPT-6-Sol ve
  GPT-6-Luna listeye girdi. Antigravity: Gemini 3.8 Flash, Claude Opus 5.5, Claude Sonnet 5.5 ve
  GPT-OSS 120B; artık sunmadığı eski modeller kalktı.
- **Kılavuz, analiz sırasında ajanın neye dokunabildiğini** ve neden yalnız güvendiğiniz repo'ları
  eklemeniz gerektiğini anlatıyor.
- **Sohbet cevapları daha okunaklı.** Cevaptaki tablolar tablo olarak görünür; linkler yeni
  sekmede açılır; cevap kutusu yazdıkça büyür; **Use this** cevabı kutuya geri değil notlarınıza
  koyar. Bütün belge hakkında, bir satır seçmeden, alttan soru sorabilirsiniz.
- **Tasarım önizlemesine soru sorun.** Önizleme düğmesi belgenin başlığında. Önizlemede bir
  bölüme tıklayın, belgede seçilmiş bir satır gibi altında soru kutusu açılır. `#fff` (Light) /
  `#000` (Dark) diye yazılmış renkler de okunur.
- **EXPERIENCE.md'nin promptları kopyalamaya hazır** — her prompt bir kart. Kimsenin istemediği
  isteğe bağlı belge artık listede görünmüyor.
- **Menü çubuğu bildirimleri projenin adını söyler**, üç harfli kodunu değil.

## [3.3.2] — 2026-09-28

- **Menü çubuğu uygulaması: eski sunucuyla eski beta yok.** 3.3.0 sunucusuyla konuşurken
  uygulama *Beta 3.2-beta9* gösteriyordu; artık beta'yı yalnızca sunucu onun kararlı sürümden
  yeni olduğunu söylediğinde gösteriyor.

## [3.3.1] — 2026-09-28

- **Kanalını seç.** Sol alttaki sürüme tıkla: *Stable* ve, kararlı sürümden yeni bir beta
  varsa, *Beta* listelenir. Birini seçersin, Kortext onu kurar ve o kanaldan ilerler. Beta'da
  her kararlı sürümü de alırsın, sonraki beta için beta'da kalırsın. Stable'a dönmek sürümü asla
  düşürmez: bir sonraki kararlı sürümü bekler. Menü çubuğu uygulamasının ayarlarında da aynı
  iki satır var; birinde yaptığın seçim ötekinde de geçerli.
- **Eski beta önerilmiyor.** Kararlı sürümden eski bir beta artık gösterilmez (3.3.0,
  *Try beta version 3.2-beta9* gösteriyordu).

## [3.3.0] — 2026-09-28

- **Belge penceresi baştan düzenlendi.** Üstte belgenin adı ve durumu, sağda **⋯**, **Approve**
  ve **Close**. Edit ve Export ⋯ menüsünde. Belgenin adına tıklayınca eski sürümler açılır; bir
  tarih seçince metin o sürümden bu yana neyin değiştiğini gösterir.
- **Soru solda, karar sağda.** Bir satırın altındaki kutuda **Ask** ve **Get a suggestion** hep
  solda, kararlar sağda: soruda **Add answer**, satırda **Add note**, istekte **Reject · Accept**.
  Deny ile Discard tek kelime oldu: *Reject*. Enter her yerde yeni satır açar; göndermek için
  düğmeye basılır. Checkbox'lar kalktı.
- **İstekler yönünü okla söyler.** Gelen istek `→ STACK`, giden istek `← BRIEF`.
- **Etiketler.** Karar verilen satırda **ANSWERED**, **ACCEPTED**, **REJECTED**; belge metninde
  satır sonunda **NOTE #1**, **CHANGED**, **NEW**, **SUGGESTION**. Büyük harf yalnız etiketlerde,
  düğmelerde değil. **SUGGESTION**, personanın girdilerde bulmadığı, kendi önerdiği satırı
  gösterir.
- **Apply her şeye karar verince açılır.** O zamana kadar yanında kaçına karar verildiği yazar
  (`2 of 3 decided`); belge böylece tek seferde yeniden yazılır. Yazılırken **Writing…** der.
- **Brief'te Apply gerçekten çalışıyor.** Kabul edilen istekleri işlenmiş brief taslak olarak
  editörde açılır; **Save** brief'i günceller ve istekleri kapatır. Eskiden düğme ya gri kalıyor
  ya da taslak açılır açılmaz kapanıyordu.
- **Elle düzenleme incelenir.** Ajanın yazdığı bir belgeyi elle düzeltip kaydedince belge taslağa
  döner ve yazarı değişikliğinizi okur: karşılanan istekleri kapatır, açık kalan ya da çelişen
  yeri size soru olarak sorar. *Save, requests done* kalktı.
- **Brief nereden değişirse değişsin.** Brief'i panelin dışında, bir editörde değiştirseniz de
  onu okuyan belgeler yeni brief'e göre yeniden kontrol edilir.
- **Continue sebebini söyler.** Brief onaylı değilken Continue artık "başladı" deyip hiçbir şey
  yapmıyor; brief'in onaylanması gerektiğini söylüyor.
- **Antigravity'de effort.** Bir modelin kabul etmediği effort seviyesi komuta hiç eklenmiyor;
  model değişince uymayan seviye varsayılana düşüyor ve seçici yalnız o modelin seviyelerini
  gösteriyor. Eskiden brief kontrolü bu yüzden düşüyor ve zincir duruyordu.
- **El sıkışma kartı sadeleşti.** Başlık ve belge sayısı solda, **Export documents** düğmesi
  sağda; dişliyi açmak gerekmez. EXPERIENCE teklifi komut kartlarıyla aynı ağırlıkta ve en
  üstte — karar bekleyen tek şey, üç başlama yolunun önünde. Açıklama metinleri gitti.
- **Proje kodu tam üç harf ya da rakam.**

## [3.2.0] — 2026-09-20

- **EXPERIENCE.md, isteğe bağlı.** Zincirin kendiliğinden yazmadığı, el sıkışmada sunulan
  bir belge daha: tasarımı yapacak yapay zekânın ihtiyacı olan brief — yolculuklar, her ekran
  durumlarıyla, metinler birebir — ve yapıştırmaya hazır prompt'lar: bir ana prompt, yolculuk
  başına bir prompt, hangi tasarım aracı olursa olsun. El sıkışma kartında *Write
  EXPERIENCE.md*'ye basın; motor ve model düğmenin üstündeki satırdan seçilir. Tasarım zaten
  elinizdeyse atlayın. Proje klasöründe zaten bir tasarım varsa `DESIGN.md` yenisini uydurmaz,
  onu belgeler. El sıkışmadan sonra belge proje sahibinindir.
- **n/a artık prime'ın kararı.** Yazarın "bu projeye gerekmez" dediği belge artık kendiliğinden
  kesinleşmiyor: Action Needed'a `n/a?` olarak gelir, *Approve n/a* kesinleştirir. Katılmıyorsanız
  bir not bırakıp revizyon isteyin; yazar döner, belgeyi yazar.
- **Export.** Belge panelden dosya olarak çıkar: çekmecedeki **Export** açık belgeyi indirir,
  projenin dişlisindeki **Export documents** yazılmış her belgeyi tikli listeler — All, None ya
  da seçin — ve seçtiklerinizi tek bir zip olarak indirir. `.kortext/` gizli bir klasördür,
  dosya seçme penceresi göstermez; `EXPERIENCE.md` tasarım yapay zekâsına böyle ulaşır.
- **Soru-cevap yanıtın yanında kalır.** Başka yere tıklayınca yazma kutusu kapanır; yanıta
  tıklayınca ek soru için yeniden açılır; üstündeki × soru-cevabı kaldırır. *Suggest* yalnız bir
  soruda ya da bir istekte görünür — yazarın önerecek bir şeyi olduğu yerde; düz bir satırda
  değil.

- **macOS için menü çubuğu uygulaması.** Sürümün yanında `Kortext.zip`, notarize edilmiş,
  kendini güncelleyen. Proje başına bir kart: sizi bekleyen belgeler — `approve`, `review`,
  `failed` — ve yazılmakta olanlar, gri; satıra basınca panel o belgede açılır. ⏻ sunucuyu
  başlatır ya da iki basışta durdurur; uygulama kalır. Uygulama açılınca sunucuyu da
  kaldırır. Bir belge geldiğinde, bir adım başarısız olduğunda, bir brief geri döndüğünde ya da
  bir zincir tamamlandığında bildirim — projenin dilinde, paneli olayın olduğu yerde açan.
  Uygulaması olmayan Mac'te panel onu güncelleme şeridinin yerinde sunar — bir seferde tek
  şerit.
- **Motor satırı kontrolün kendisi.** Start'ın yanındaki `codex · default · high ›` seçiciyi
  açar; *Change model* gitti. Proje ekleme de aynı satırı ve aynı seçiciyi taşır, efor hep
  yazılı.
- **Proje adının yanındaki ⚙** Restart, Archive ve Remove'u yolun altında açar, her biri
  yerinde onay ister; sayfanın altı boş. Restart kehribar. El sıkışmadan sonra motor satırı ve
  düğmeleri gider — kortext o projeden çekilmiştir.
- **Approve anyway.** Şablon satırını olduğu gibi taşıyan taslak yine reddedilir, ama panel
  artık satırı gösterir — tıklayınca oraya gider — ve ısrar etme yolu drawer'ın altında,
  Request revision'ın yanında, okumanız bitene kadar bekler.
- **Stable version / Try beta version.** Uygulamanın ayarlarında iki satır; her biri kendi
  türünün en yenisini ve sizde kurulu olup olmadığını gösterir. Birine basınca kurulur —
  sunucu yeniden başlar, uygulama aynı kanala geçer; ötekine basınca geri dönersiniz. Panelin
  durum çubuğu aynı çifti taşır: çalışan kanal bir basışta denetler, öteki bir basışta
  kurulur. Güncelleme şeridi kanalınızı izler.
- **Kısa sürümler** her yerde: `3.2-beta3`, `3.2`, `3.1.2`.
- **Continue tutar** adım koşar görülene kadar; ikinci basış artık tekrar duraklatmaz. Başka
  yerden — menü çubuğu uygulaması, başka sekme — yapılan duraklatma panele ulaşır.
- İki URL içeri girer: `/?project=<id>` ve `/?project=<id>&doc=<rel>`. Diğer araçlar
  belgelerin altında, üstünde değil. Remove'un uyarısı Kopeng'den söz etmez.

## [3.1.2] — 2026-09-14

- **Güncelleme şeridi görünür.** Başlığın altında herhangi bir kart gibi duran gri satır yerine
  iki ekranda da başlığın altında, mavi, düğmesi sağda. Kurulumdan sonra **Quit** sunar; yeniden
  başlatmak bir basış ve bir `kortext`. Panel açılışta ve sonra her saat sürüm bakar, sunucu npm'e altı saatte bir yerine en
  çok saatte bir sorar — gün boyu açık duran panele de sürüm düşer.

## [3.1.1] — 2026-09-14

- **Change model.** CLI, model ve effort düğmelerin altında, proje adının sağında tek satır —
  `claude · sonnet · high` — ve CLI'ların kendi ekranı gibi bir seçicide değişir: chip'ler, her biri bir satır açıklamalı
  model listesi, effort segmenti. Her seçim anında kaydedilir.
- **Proje başına effort.** Aynı pencerede üçüncü bir seçim, bu kavramı bilen CLI'lar için:
  `claude --effort`, codex'in `model_reasoning_effort`'u, `agy --effort` — her CLI'ın kendi
  seçicisinin sunduğu seviye ve modellerle.
- Satırdaki hata nedeni belge adının altında kendi satırında durur, kesilmeden önce iki satır;
  çekmecede düz yazı 100 karaktere kadar uzar.
- **Logo.** Yeni yazı markası ve ikon: açık temada eskiz kılavuzları üzerinde çizgi harfler,
  koyuda dolu; favicon tek başına `x`. Panel başlığı, README ve favicon bunları kullanır.
- **Daha geniş çekmece.** 720'den 880px'e; bantlar, tablolar, kod ve tasarım sayfası için.
  Düz yazı 78 karakterlik ölçüsünü korur.
- **İstek başına tek karar.** İsteyen belgede kabul edilen istek hedefe işaretli olarak iner —
  *accepted there* — aynı kişiye ikinci kez sorulmaz; işaret yine kaldırılabilir ve istek hedefin
  bir sonraki yeniden yazımına oradaki her şeyle birlikte girer. Send, Accept oldu.
- **Gönderilmiş tepsi tek belgeye aittir.** Apply'dan sonra tepsi bir sonraki açılan belgede de
  salt okunur kalıyordu — × yok, Apply pasif — ve yeniden yazım çekmece kapalıyken inerse
  sonsuza dek; bir belgenin notları başka belgede işaretsiz duruyordu. Artık belge, sürümü ya
  da koşunun sonucu değişince temizleniyor.
- **Öneri iste, yanıtı al.** Ask'in yanındaki **Suggest** tek kelime yazmadan yazara ne
  önerdiğini sorar; her yanıtın altındaki **Use as my answer** onu tek basışta sorunun notu
  yapar — istek satırında ise Accept ya da Deny için not kutusunu doldurur.
- **Tasarım önizlemesi tasarımcının yazdığını okur.** `--color-primary` kadar `color.primary`
  adları; tek satırda `light #X, dark #Y`; düz yazıda `space.md = 16`, px olarak çizilir. Eskiden
  "karar verilmiş token yok" diyen gerçek bir DESIGN.md artık paletini iki modda çiziyor.
- **Brief kabul etmez, taslak hazırlar.** Brief'e gelen bir istek, nedeni tooltip'te saklı
  kapalı bir Accept yerine satırında **Draft the change** gösterir.

## [3.1.0] — 2026-09-14

İlk açık sürüm.

3.1.0'dan önce bu adla yayımlanan farklı bir araçtı. Kişisel olarak kullandım ve hiç piyasaya sürmedim. Bu benzer bir yerden başlayan ama yeni bir üründür.

Biçim [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)'a dayanır; Kortext [Semantic Versioning](https://semver.org/spec/v2.0.0.html) izler.
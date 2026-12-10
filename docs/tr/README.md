<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/social-preview-dark.png">
    <img src="../assets/social-preview.png" alt="Kortext — yapay zekâyla geliştirmenin proje beyni" width="880">
  </picture>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/kortext"><img alt="npm" src="https://img.shields.io/npm/v/kortext.svg"></a>
  <a href="https://github.com/erayendes/kortext/releases"><img alt="Kortext.app" src="https://img.shields.io/github/v/release/erayendes/kortext?include_prereleases&label=Kortext.app&logo=apple&logoColor=white"></a>
  <a href="https://github.com/erayendes/kortext/actions/workflows/kortext-ci.yml"><img alt="CI" src="https://github.com/erayendes/kortext/actions/workflows/kortext-ci.yml/badge.svg"></a>
  <img alt="Node" src="https://img.shields.io/node/v/kortext">
  <a href="../../LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg"></a>
  <a href="https://milowda.com"><img alt="Yerli üretim" src="https://img.shields.io/badge/YERL%C4%B0%20%C3%9CRET%C4%B0M-red?style=flat&label=%F0%9F%A4%9D&color=red&link=https%3A%2F%2Fmilowda.com"></a>
</p>

🇬🇧 [For English press 9](../../README.md)

Yapay zekayla ürün geliştirirken hep aynı iki duvara çarpıyordum: projenin nerede durduğunu göremiyordum ve bir noktada model, üzerinde anlaştığımız kuralları bırakıp kafasına göre takılmaya başlıyordu.

Biliyorum, siz de bu durumu yaşıyorsunuz, sadece henüz adını koyamadınız.
Ama ben koydum. Adı **Kortext**.

# Kortext

Kortext, ürün geliştirmeye başlamadan önce yapay zekayla el sıkıştığınız bir **ürün anayasası**.

Verdiğiniz **`BRIEF.md`** üzerinden alanında **uzman 10 farklı persona**nın hazırladığı **14 mimari belge** modelin her zaman başvuracağı tek gerçek kaynak oluyor.
Yazdığınız brief yeterli değilse Kortext bunu söylüyor. `BRIEF.md` için açıklamalar ve bir örnek panelde var.

Tek bir insan rolü var, **`Prime`**. 
Diğer personalar; `product manager`, `architect`, `designer`, `growth expert`, `security engineer`, `DevOps engineer`, `DBA`, `compliance expert`, `copywriter` ve `QA engineer`.

Brief referansıyla Kortext’in ürettiği belgeler; `PRODUCT.md`, `STACK.md`, `STRUCTURE.md`, `ARCHITECTURE.md`, `DESIGN.md`, `GROWTH.md`, `SECURITY.md`, `ENVIRONMENT.md`, `DATABASE.md`, `API.md`, `LEGAL.md`, `CONTENT.md`, `ENGINEERING.md`, `TEST.md`. Bir de en sonunda isteğe bağlı `EXPERIENCE.md` ve onun `PROMPTS.md`'si var.

<p align="center">
  <img src="../assets/panel-documents.png" alt="Analiz sürerken: belgeler gruplar altında, her birinin yazarı ve durumu" width="880">
</p>

Yazılan her bir belge incelemeniz için önünüze düşüyor. Üşenmeyin, okuyun. **Emin olun buna değecek.**
 
Belgelerde **size yöneltilmiş sorular** olabilir, daha önceden yazılmış bir belgeye **değişiklik talebi** olabilir ya da yazılacak bir belgeye not olabilir. Bunlar modelin kendi bildirimleri. 
Bunlarla birlikte istediğiniz satırı seçerek, soru sorabilir ve değişiklik talep edebilirsiniz.
Eğer model bir belgede değişiklik isterse ve siz onaylarsanız, o belge tekrar pipeline’a girer.
Belgelerin birbiriyle bu ilişkisi sebebiyle bazen bir döngü gibi bir belge bir kaç defa önünüze geliyor. Bunu yaparken epeyce token tüketiyor. Ama sonradan boşa gidecek zamanın ve tokenların önüne geçiyor. **Dip toplamda çok daha karlı**.

Tüm yazım işi bittiğinde proje klasörünüz içinde bir `.kortext` dizini ve içinde ürün anayasanız olacak.
Bundan sonrasında hangi yapay zeka aracını hangi arayüzden kullanıyorsanız geliştirmeye orada devam edeceksiniz. 
Kortext bu noktada görevini tamamlamış olacak. Oturum açmanız, anahtar girmeniz ya da API ayarlamanız gerekmez. Kortext anonim kullanım istatistikleri toplar; neyin gönderildiği ve nasıl kapatılacağı [Telemetri](#telemetri) bölümünde.

Bu arada, daha önce başlamış projeleri de unutmadım. Kortext, mevcut kod tabanını analiz ederek oradan da başlayabiliyor. Projenin durumuna göre yeni öneriler sunabilir. 

Belge yazımını takip etmek için küçük bir MacOS menü bar uygulaması da hazırladım. Detayları MACOS.md’de.

# Telemetri

Kortext anonim kullanım istatistikleri toplar. Bu veriler Google Analytics'e gönderilir. Menü çubuğu uygulaması da çökmeleri ve açılışları Firebase üzerinden bildirir.

- **Gönderilenler:** Kortext sürümü ve kanalı (stable ya da beta), npm'den kurulup kurulmadığı, işletim sistemi, kaç ajan CLI'ının kurulu olduğu ve hangisini kullandığınız, proje türü (yeni ya da mevcut), belge dil kodu (`tr` gibi), her analiz adımının adı (`stack` gibi), adımın ne kadar sürdüğü ("1 ile 5 dakika arası" gibi süre aralıkları halinde), neden yarıda kaldığı (zaman aşımı, hatalı çıkış kodu, çıktı olmaması, durdurulma ya da yeniden başlatma), onaylar, panelde açılan ekran (projeler, proje, belge, hazırlık ya da aktarım) ve ilk çalıştırmada üretilen rastgele bir kimlik.
- **Hiç gönderilmeyenler:** proje adları, klasör yolları, brief'iniz, belgeler, sorularınız, ajanın yazdıkları, oluşturduğunuz dosyaların adları ve sizin yazdığınız diğer içerikler.
- **Kapatma:** Kortext'i `KORTEXT_TELEMETRY=0` (ya da `DO_NOT_TRACK=1`) ortam değişkeniyle başlatın. Sunucuyu menü çubuğu uygulaması başlatıyorsa `~/.zshrc` dosyasına `export KORTEXT_TELEMETRY=0` satırını ekleyin. Panel ve menü çubuğu uygulaması da sunucunun ayarına uyar. CI'da ve Kortext bir git deposundan çalışırken de kapalıdır.

İlk çalıştırmada terminale bununla ilgili tek satırlık bir bilgi yazdırılır. Sunucu her açılışta bu bilgiyi kendi günlük dosyasına da (`~/.kortext/kortext.db.log`) yazar. Rastgele kimlik `~/.kortext/telemetry.json` dosyasındadır; dosyayı silerseniz yenisi üretilir. Bütün olayların listesi [dev/ANALYTICS.md](../../dev/ANALYTICS.md) dosyasında.

# Son söz

Kortext'i tek başıma, akşamları yapıyorum ve MIT lisansıyla dağıtıyorum. 
Eğer projeniz için doğru bir yol gösterici olduysa, işte tam olarak bunun için uğraştım. 
Harika ürünleriniz olsun.

MIT © Eray Endes

[INSTALL](INSTALL.md) · [GUIDE](GUIDE.md) · [MACOS](MACOS.md) · [SUPPORT](../../.github/SUPPORT.md) · [SECURITY](../../.github/SECURITY.md) · [CHANGELOG](CHANGELOG.md)
# macOS Menü Çubuğu Uygulaması

🇬🇧 [For English press 9](../MACOS.md)

Bu isteğe bağlı tamamlayıcı bir macOS uygulamasıdır. İkinci bir ürün değil, Kortext’in sürecini görmenizi kolaylaştıran bir penceredir. 

## Yükleme

Çalışması için öncelikle [Kortext’in yüklü olması](INSTALL.md) gerekir. Eğer yüklü değilse, uygulama bunu bildirir ve yükleme komutunu gösterir.

Kortext.zip, [GitHub Releases](https://github.com/erayendes/kortext/releases) sayfasında onu taşıyan en yeni sürümün altında. 
İndirdiğiniz arşivi açın, Kortext.app dosyasını /Applications klasörüne sürükleyin ve açın. 
Uygulama noter tasdiklidir ve bundan sonra kendini günceller. — Kurmak için yapmanız gereken tek işlem budur.

## Nasıl kullanılır

<p>
  <img src="../assets/app-popover.png" alt="Menü çubuğu uygulaması: proje başına bir kart, sizi bekleyen belgeler" width="300">
  <img src="../assets/app-settings.png" alt="Ayarlar: login'de başlat, bildirimler, iki sürüm satırı" width="300">
</p>

Uygulamayı açtığınızda sunucu çalışmıyorsa arka planda başlatılır. Terminalden komut girmenize gerek kalmaz. 
Menü çubuğundaki ikon, sizi bekleyen belge sayısını gösterir.

Her proje için bir kart bulunur. Karar gerektiren bir satırı tıkladığınızda [panel](GUIDE.md) o belgede açılır. Bekleyen belge olmadığında bu durum belirtilir.

Alt kısımda bulunan ⏻ simgesi sunucuyu başlatır; iki kez tıklandığında ise durdurur. 
Yanındaki “open panel” seçeneği, paneli tarayıcınızda açar.

## Bildirimler

Bir değişiklik olduğunda sizi bilgilendirir: Bir belge onay bekliyor, bir adım başarısız oldu, bir belge sorularla geri döndü, bir zincir tamamlandı. 

Bildirime tıkladığınızda panelde o belge açılır.

## Çökme raporları

Uygulama, çökmeleri ve açılışları Firebase (Crashlytics ve Analytics) üzerinden bildirir; bu bildirimlerde uygulama sürümü, macOS sürümü, kanal (stable ya da beta) ve rastgele bir kimlik yer alır. Projelerinizle ilgili hiçbir bilgi gönderilmez.

Uygulama, sunucunun telemetri ayarına uyar: Kortext `KORTEXT_TELEMETRY=0` ya da `DO_NOT_TRACK=1` ile çalışıyorsa uygulama da hiçbir şey göndermez. Yalnızca uygulamada kapatmak için `defaults write com.milowda.kortext telemetry -bool NO` komutunu çalıştırın ve uygulamayı yeniden açın. Ayrıntılar [Telemetri](README.md#telemetri) bölümünde.

[README](README.md) · [INSTALL](INSTALL.md) · [GUIDE](GUIDE.md) · [MACOS](MACOS.md) · [SUPPORT](../../.github/SUPPORT.md) · [SECURITY](../../.github/SECURITY.md) · [CHANGELOG](CHANGELOG.md)

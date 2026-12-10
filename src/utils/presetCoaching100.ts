// src/utils/presetCoaching100.ts
// API anahtarı gerektirmeyen 100 derinlemesine lise / YKS / LGS koçluk sorusu ve ayrıntılı rehberlik cevapları.
// 5 kategori x 20 soru = 100 soru (motivasyon, program, kaygi, odak, sinav_strateji).

import type { PresetMessage } from '../types/timecoach.ts';

export const PRESET_MESSAGES_100: PresetMessage[] = [
  // ==========================================================
  // 1-20: MOTİVASYON
  // ==========================================================
  {
    mesajId: 1,
    kategori: 'motivasyon',
    baslik: 'Hiç ders çalışma motivasyonum yok, ne yapmalıyım?',
    cevapMetni:
      'Motivasyon çoğu zaman çalışmaya başlamadan önce değil, başladıktan sonraki ilk 5–10 dakika içinde ortaya çıkar; buna "davranışsal aktivasyon" denir. Yani istek gelmesini beklersen günler geçebilir.\n\n• 50 dakikalık dev hedefi geçici olarak rafa kaldır ve kendine yalnızca 10 dakika çalışma sözü ver.\n• Masada en kolay, en az direnç gördüğün testten veya özetten sadece 5 soru seç.\n• Odak Modu’nu başlat; 10 dakika dolduğunda devam etmek istemezsen bırakma hakkın serbest olsun. Çoğu öğrenci 10. dakikada akışa girip bloğu kendiliğinden tamamlar.',
  },
  {
    mesajId: 2,
    kategori: 'motivasyon',
    baslik: 'Dün hiç çalışamadım, kendimi çok suçlu hissediyorum',
    cevapMetni:
      'Tek bir boş gün haftanın tamamını ya da sınav hedefini silmez; aksine aşırı suçluluk hissi ertesi günü de felç eden en büyük tuzaktır. Zihnin fiziksel yorgunluk veya duygusal yük nedeniyle dinlenmeye ihtiyaç duymuş olabilir.\n\n• "Hepsi ya da hiçbiri" düşüncesini bırak: dünü sıfır diye bugünü cezalandırma.\n• Dünün tüm birikmiş saatlerini tek güne yığmaya çalışma; bu yalnızca yeni bir erteleme döngüsü başlatır.\n• Bugüne yalnızca 25 dakikalık hafif bir konu tekrarı ile yumuşak bir dönüş yap ve ritmi yeniden kur.',
  },
  {
    mesajId: 3,
    kategori: 'motivasyon',
    baslik: 'Çok geride kalmış hissediyorum, yetişmeyecek gibi',
    cevapMetni:
      'Tüm müfredatı aynı anda zihninde taşımaya çalışmak kaygıyı büyütüp hareket kabiliyetini kilitler. Sınav hazırlığı maratonunda yetişmeyen konular değil, plansız harcanan haftalar kaybettirir.\n\n• Genel müfredatı şimdilik kapat ve yalnızca önümüzdeki 14 günü planla.\n• Her dersten sınavda en sık soru çıkan, temel oluşturan 2 kritik konuyu seç.\n• Günde 3 odaklı blok (toplam 2,5 saat) bile bir ayda 75 saatlik ciddi bir kapanma sağlar; hız değil düzenli temas kazandırır.',
  },
  {
    mesajId: 4,
    kategori: 'motivasyon',
    baslik: 'Başlamak istiyorum ama sürekli erteliyorum',
    cevapMetni:
      'Erteleme bir tembellik ya da karakter kusuru değildir; genellikle önündeki görevin belirsiz, büyük veya hata yapma korkusu taşımasından kaynaklanan duygusal bir kaçınma tepkisidir.\n\n• Görevi somutlaştır: "Matematik çalışacağım" yerine "Fonksiyonlar sayfa 42’den ilk 8 soruyu çözeceğim" yaz.\n• "2 Dakika Kuralı"nı uygula: masayı topla, kitabı aç ve yalnızca ilk 2 soruyu kalemle çözmeye söz ver.\n• Başlama sürtünmesini düşürmek için bir önceki akşamdan yarının ilk kitabını masanın üzerinde açık bırak.',
  },
  {
    mesajId: 5,
    kategori: 'motivasyon',
    baslik: 'Arkadaşlarım benden çok daha hızlı ilerliyor',
    cevapMetni:
      'Herkesin önceki sınıf temeli, güçlü olduğu ders alanı, okul temposu ve kavrama hızı farklıdır. Başkasının 3. kitabını bitirmesi senin öğrenme kaliteni belirlemez; hatta yüzeysel hızlı gidiş çoğu zaman denemelerde patlar.\n\n• Kıyaslamanı sınıftaki arkadaşlarınla değil, 14 gün önceki kendi deneme ve odak sürenle yap.\n• Başkalarının çözdüğü soru sayısını dinlemek yerine kendi yanlış defterindeki konuların azalıp azalmadığını ölç.\n• Kendi hızında sağlam oturtulmuş 1 konu, yarım yamalak geçilmiş 4 konudan daha yüksek net getirir.',
  },
  {
    mesajId: 6,
    kategori: 'motivasyon',
    baslik: 'Çok çalışıyorum ama emeğimin karşılığını alamıyorum',
    cevapMetni:
      'Saatlerce masa başında kalmakla verimli öğrenme her zaman aynı şey değildir. Çoğu öğrenci bildiği konulardan çok soru çözüp zayıf noktalarını analiz etmediği için netlerinin sabit kaldığını görür.\n\n• Son 1 haftalık çalışma saatlerinin ne kadarını "yeni hata öğrenmeye", ne kadarını "zaten bildiğini tekrar çözmeye" ayırdığını incele.\n• Sadece konu okuyup video izlemek yerine aktif hatırlama (kitabı kapatıp boş kâğıda anlatma) yöntemine geç.\n• Bilgi girişinden 24 saat ve 7 gün sonra kısa tekrar yapmazsan beyin veriyi siler; küçük aralıklı tekrarlarla net artışı görünür hale gelir.',
  },
  {
    mesajId: 7,
    kategori: 'motivasyon',
    baslik: 'Yıl ortasında enerjim tamamen tükendi (tükenmişlik)',
    cevapMetni:
      'Sürekli yüksek tempoyla molasız ve sosyal ödülsüz çalışmak bir süre sonra duygusal ve zihinsel tükenmişliğe (burnout) yol açar. Bu durumda kendini zorlamak yerine kısa ve bilinçli bir toparlanma gerekir.\n\n• Önümüzdeki 2 gün için günlük hedefini %40 azalt ve kendine suçluluk duymadan dinlenme saati tanı.\n• Uyku saatini sabitle, gün ışığında 20 dakikalık yürüyüş yap ve ekransız gerçek dinlenme uygula.\n• Eski tempoya tek seferde dönmek yerine 3 gün boyunca küçük bloklarla yeniden ivme kazan.',
  },
  {
    mesajId: 8,
    kategori: 'motivasyon',
    baslik: 'Sevmediğim ve zorlandığım bir derse nasıl oturabilirim?',
    cevapMetni:
      'Beyin başarısızlık hissi yaşadığı dersten otomatik olarak uzak durur. Zorlandığın derse doğrudan ağır testlerle girmek yerine özgüveni yeniden kuracak bir "köprü blok" yöntemi kullanmalısın.\n\n• Zor dersi günün en dinç olduğun ilk bloğuna koy ki zihinsel enerjin tamken yüzleşesin.\n• Doğrudan zor soru bankası yerine temel düzey anlatım veya çözümlü 10 örnek soru inceleyerek başla.\n• Sevmediğin dersin hemen arkasına en çok keyif aldığın dersi veya küçük bir ödül molasını yerleştir.',
  },
  {
    mesajId: 9,
    kategori: 'motivasyon',
    baslik: 'Ailem veya çevrem potansiyelime inanmıyor, hevesim kırılıyor',
    cevapMetni:
      'Çevreden gelen küçümseyici veya kaygılı yorumlar genellikle onların kendi endişelerini ya da bilgi eksikliğini yansıtır; senin gerçek öğrenme kapasiteni ölçmez.\n\n• Kendini tartışmalarla savunmak için enerji harcamak yerine küçük, ölçülebilir haftalık sonuçlara odaklan.\n• Takibini yazılı tut: haftalık tamamladığın bloklar ve yaptığın net artışları kendi somut kanıtın olur.\n• Sınav sürecinde destekleyici en az bir öğretmen veya arkadaş çevresiyle temas kurup olumsuz gürültüyü sınırla.',
  },
  {
    mesajId: 10,
    kategori: 'motivasyon',
    baslik: 'Hedefim çok yüksek ama kendime güvenemiyorum',
    cevapMetni:
      'Büyük hedefler ilk bakışta ulaşılması imkânsız görünür; çünkü zihin bugünkü seviyenle final sonucunu yan yana koyar. Oysa yüksek hedefler günlük mikro alışkanlıkların bileşik sonucudur.\n\n• Büyük hedefi duvarına as ama her gün yalnızca "bugün şu 2 saati tamamlama" görevini yönet.\n• Özgüven düşünceden değil, verdiğin küçük sözleri tutmandan doğar; bu hafta tutabileceğin gerçekçi hedefler koy.\n• Her tamamladığın odak bloğunu işaretleyerek zihnine "ben yapabiliyorum" kanıtı biriktir.',
  },
  {
    mesajId: 11,
    kategori: 'motivasyon',
    baslik: 'Tatil veya hafta sonu sonrası çalışma ritmine dönemiyorum',
    cevapMetni:
      'Tatilde bozulan uyku ve ekran düzeni sonrası pazartesi günü bir anda eski ağır tempoya dönmeye çalışmak sert bir duvara çarpmak gibidir.\n\n• İlk gün tam tempo yerine "ısınma günü" ilan et ve normal bloğunun %60’ıyla başla.\n• İlk bloğa en sevdiğin ve kolay ilerlediğin konuyu koyarak yeniden başlama dopamini üret.\n• Akşam saatinden itibaren uyku saatini normale çek; ertesi gün ritmin kendiliğinden yerine oturduğunu göreceksin.',
  },
  {
    mesajId: 12,
    kategori: 'motivasyon',
    baslik: 'Bir deneme kötü geçtiğinde günlerce kitap açamıyorum',
    cevapMetni:
      'Tek bir deneme sınavını kimliğinin ve tüm geleceğinin ölçütü gibi görmek en küçük düşüşte moralini yerle bir eder. Deneme sınavları yargı makinesi değil, röntgen cihazıdır.\n\n• Kötü geçen denemeden hemen sonraki akşam ağır analiz yapmak yerine 2 saat mola verip duygusal yoğunluğun inmesini bekle.\n• Ertesi gün denemeyi "net kaç" diye değil, "bana hangi 2 konu eksiğini açıkça gösterdi" gözüyle incele.\n• En çok hata gelen tek bir konudan 30 dakikalık düzeltme çalışması yapmak çaresizlik hissini anında kontrol hissine çevirir.',
  },
  {
    mesajId: 13,
    kategori: 'motivasyon',
    baslik: 'Sürekli "ya olmazsa" düşüncesiyle çalışma isteğimi kaybediyorum',
    cevapMetni:
      'Gelecekteki olasılıklara dair senaryolar üretmek beyni tehlike modunda tutar ve bugünkü çalışma enerjisini tüketir. Kontrol edemediğin sonucu düşündükçe, kontrol edebildiğin bugünü kaybedersin.\n\n• "Ya olmazsa" düşüncesi geldiğinde kâğıda şu soruyu yaz: "Şu anki 45 dakikayı verimli geçirirsem ihtimalim artar mı, azalır mı?"\n• B planlarını yıl boyunca her gün sorgulamak yerine yalnızca belirli dönemlerde rasyonelce değerlendir, çalışma saatinde tamamen eyleme dön.\n• Dikkatini sonuçtan sürece çektiğinde zihnindeki baskı belirgin biçimde hafifler.',
  },
  {
    mesajId: 14,
    kategori: 'motivasyon',
    baslik: 'İlk haftalardaki heyecanım bitti, her gün aynı rutin sıkıcı geliyor',
    cevapMetni:
      'Başlangıç heyecanı geçicidir; uzun sınav yolculuğunu ayakta tutan şey heyecan değil sistemdir. Rutin sıkıcı geldiğinde tamamen bırakmak yerine sistemi tazeleyecek küçük değişiklikler yapmalısın.\n\n• Çalışma düzenine çeşitlilik kat: haftanın 2 günü ders sırasını değiştir veya farklı bir kütüphane/masa köşesi dene.\n• Sosyal Odak Odaları’nı kullanarak aynı anda çalışan öğrencilerle ortak sessiz odak seansları yap.\n• Haftalık küçük meydan okumalar belirle (ör. "Bu hafta paragrafta ortalama süremi 1 dakika düşüreceğim").',
  },
  {
    mesajId: 15,
    kategori: 'motivasyon',
    baslik: 'Çevremde ders çalışan kimse yok, yalnız hissediyorum',
    cevapMetni:
      'Sosyal çevre çalışma davranışını doğrudan etkiler; etrafta herkes dinlenirken tek başına masada kalmak ekstra irade gerektirir.\n\n• Fiziksel çevren uygun değilse okul kütüphanesi, etüt merkezi veya belediye çalışma salonlarını değerlendir.\n• TimeCoach AI içindeki Sosyal Odak Odaları’na katılarak gerçek zamanlı çalışan bir akran topluluğunun parçası ol.\n• Öğrenme sürecini haftalık kısa sohbetlerle en az bir öğretmeninle paylaşmak yalnızlık hissini ciddi oranda azaltır.',
  },
  {
    mesajId: 16,
    kategori: 'motivasyon',
    baslik: 'Mezun senesindeyim / tekrar hazırlanıyorum, yükü ağır geliyor',
    cevapMetni:
      'Tekrar hazırlanmak geçmişin pişmanlıkları ve çevrenin soruları nedeniyle ekstra duygusal yük taşır. Ancak bu yıl elinde çok büyük bir avantaj var: sınavı, soru tarzlarını ve kendi zayıf noktalarını artık tanıyorsun.\n\n• Geçen yılki hatalarından kendine saldırmak için değil, strateji kurmak için veri çıkar (ör. "Geçen yıl AYT Feni geç bıraktım").\n• Evde tüm gün tek başına kapanmak yerine gününü net mesai saatlerine böl; akşam 20:00’den sonra kendine serbest zaman bırak.\n• Sosyal bağlarını tamamen kesme; haftada bir yarım gün arkadaşlarınla veya ailenle kaliteli vakit geçirmek dayanıklılığını korur.',
  },
  {
    mesajId: 17,
    kategori: 'motivasyon',
    baslik: 'Kendimi ödüllendirmeyi bilmiyorum, hep suçlulukla çalışıyorum',
    cevapMetni:
      'Hiç durmadan ve keyif almadan çalışmak beynin ödül sistemini kurutur; bir süre sonra ders çalışma tamamen "acı" ile eşleşir.\n\n• Günlük hedeflerini bitirdiğinde vicdan azabı çekmeden yapacağın küçük bir ödül belirle (sevdiğin bir dizi bölümü, oyun, yürüyüş veya kahve molası).\n• "Daha bitmedi" diyerek geceyi uzatmak yerine hedeflenen saat dolduğunda kalemi bırakma disiplini geliştir.\n• Suçluluk kısa vadede çalıştırır gibi görünse de uzun vadede motivasyonu yakıp bitirir; takdir ise sürdürülebilirlik sağlar.',
  },
  {
    mesajId: 18,
    kategori: 'motivasyon',
    baslik: 'Hobilere veya spora vakit ayırınca dersim aksar diye korkuyorum',
    cevapMetni:
      'Günde 12 saat verimsizce masada oturmak yerine, 45 dakika spor veya yürüyüş yapıp zihni tazeleyerek 5 saat yüksek odaklı çalışmak çok daha fazla net getirir.\n\n• Egzersiz ve hareket beyne giden kan akışını ve öğrenme kimyasallarını (BDNF) artırır; hafızayı güçlendirir.\n• Haftada 3 gün 30–45 dakikalık fiziksel aktiviteyi programının doğal bir parçası haline getir.\n• Zihni dinlendiren hobiler (enstrüman, çizim, yürüyüş) ekranda vakit öldürmekten farklı olarak gerçek enerji yeniler.',
  },
  {
    mesajId: 19,
    kategori: 'motivasyon',
    baslik: 'Sabahları uyanıp masaya oturmak neden bu kadar zor?',
    cevapMetni:
      'Sabah kalktıktan sonraki ilk 30 dakika beyin hâlâ uyku ataleti içindedir ve karar verme kapasitesi düşüktür. Sabah ne çalışacağına o an karar vermeye çalışırsan telefon kazanır.\n\n• Sabah kalkar kalkmaz telefona bakmadan önce yüzünü soğuk suyla yıka, 1 bardak su iç ve gün ışığı al.\n• Masanın üzerinde akşamdan hazırlanmış ilk ders kitabı ve kalem hazır dursun; hiç düşünmeden otur.\n• İlk bloğu 20 dakikalık kısa ve akıcı bir soru çözümüyle başlat ki beynin hızlıca açılsın.',
  },
  {
    mesajId: 20,
    kategori: 'motivasyon',
    baslik: 'Küçük hedefler koymak gerçekten büyük başarı getirir mi?',
    cevapMetni:
      'Bileşik gelişim etkisi nedeniyle her gün yalnızca %1 daha düzenli ilerlemek birkaç ay içinde devasa bir fark oluşturur. Büyük ama tutulmayan planlar sıfır getirirken, küçük ve düzenli bloklar gerçek birikim yaratır.\n\n• Günde fazladan çözülen sadece 25 paragraf veya problem sorusu, 4 ayda yaklaşık 3.000 ekstra soru deneyimi demektir.\n• Küçük hedefleri tutturmak dopamin dengesini sağlıklı tutar ve masaya oturma direncini kırar.\n• Programını haftalık tamamlama yüzdesi %80’in üzerinde kalacak büyüklükte tutmak uzun vadede her zaman daha yüksek puan getirir.',
  },

  // ==========================================================
  // 21-40: PROGRAM
  // ==========================================================
  {
    mesajId: 21,
    kategori: 'program',
    baslik: 'Programımı ihtiyacıma göre nasıl değiştirebilirim?',
    cevapMetni:
      'İyi bir çalışma programı taşa kazınmış bir emir listesi değil, senin haftalık okul temposuna ve deneme verilerine göre güncellenen canlı bir araçtır.\n\n• Profilim sekmesine girerek günlük hedef dakikanı, tek oturum süreni (ör. 30 veya 50 dk), mola süreni ve müsait günlerini güncelleyebilirsin.\n• Değişiklikleri kaydettikten sonra "Haftalık Plan Üret" ile takvimini anında yeniden oluşturabilir, ayrıca "Tek Blok Ekle" ile özel dersler ekleyebilirsin.\n• Sağlayıcı bağladığında AI Koç sekmesinden de programını nasıl revize etmen gerektiğine dair kişiselleştirilmiş öneri alabilirsin.',
  },
  {
    mesajId: 22,
    kategori: 'program',
    baslik: '50 dakikalık çalışma blokları bana çok uzun geliyor',
    cevapMetni:
      'Odak süresi kas gibidir; ham haldeyken 50 dakika zorlamak 25. dakikadan sonra ekrana veya sayfaya boş bakmana yol açar.\n\n• Başlangıç için Profilim ekranından blok süreni 25 veya 30 dakikaya, molayı 5–10 dakikaya ayarla.\n• 2 hafta boyunca kesintisiz odaklanma alışkanlığı oturduğunda süreyi haftada 5’er dakika kademeli olarak artır.\n• Sınav gününe doğru en azından deneme ve branş testi günlerinde 45–50 dakikalık dayanıklılığa ulaşman yeterli olur.',
  },
  {
    mesajId: 23,
    kategori: 'program',
    baslik: 'Okul veya dershane sonrası çok yorgun oluyorum, nasıl plan yapmalıyım?',
    cevapMetni:
      '8 saat okul veya kurs sonrasında beynin ön lobu yoğun karar ve soyut analizden yorulmuş olur. O saatte sıfırdan ağır bir Matematik/Fizik konusu öğrenmeye çalışmak genellikle hayal kırıklığı yaratır.\n\n• Akşam saatlerini "uygulama ve pekiştirme" zamanı yap: okulda öğrendiğin konudan soru çöz, paragraf çöz veya sözel tekrar yap.\n• 20–30 dakikalık kısa akşam şekerlemesi veya açık hava yürüyüşü sonrası masaya oturmak zihni tazeler.\n• Sıfırdan öğrenilmesi gereken ağır konuları hafta sonu sabahlarına veya dersin olmadığı boş günlerin ilk saatlerine kaydır.',
  },
  {
    mesajId: 24,
    kategori: 'program',
    baslik: 'Hafta sonumu en verimli nasıl değerlendirmeliyim?',
    cevapMetni:
      'Hafta sonları hem okul yükünün olmadığı hem de deneme ve ağır konuların işlenebildiği en değerli zaman dilimidir; ancak plansız geçerse pazartesi pişmanlığına dönüşür.\n\n• Cumartesi sabahını gerçek sınav saatinde (ör. 10:00’da) tam süreli bir genel denemeye ve ardından deneme analizine ayır.\n• Cumartesi öğleden sonra ve Pazar sabahını hafta içi aksayan eksik konulara ve ağır sayısal bloklara ayır.\n• Pazar akşamını (saat 18:00 sonrası) gelecek haftayı planlamaya ve dinlenmeye bırak; zihnin yeni haftaya taze başlasın.',
  },
  {
    mesajId: 25,
    kategori: 'program',
    baslik: 'Aynı gün içinde kaç farklı ders çalışmalıyım?',
    cevapMetni:
      'Beyin bir konudan bambaşka bir alana her geçtiğinde "bağlam değiştirme maliyeti" öder ve yeniden derinleşmesi 15 dakika sürer. Öte yandan tek derse bütün günü ayırmak da zihinsel yorgunluğu artırır.\n\n• En ideal denge günde 2 ana ders + 1 kısa rutin (ör. Paragraf/Problem/Tekrar) şeklindedir.\n• Sayısal bir dersin arkasına sözel veya görsel bir ders koymak farklı beyin ağlarını dinlendirir.\n• Günde 5–6 farklı dersten 15’er dakika bakmak konular arasında yüzeysel kalmana neden olur.',
  },
  {
    mesajId: 26,
    kategori: 'program',
    baslik: 'Sayısal ve sözel dersleri gün içine nasıl dağıtmalıyım?',
    cevapMetni:
      'Analitik muhakeme ve soyut işlem gücü günün erken saatlerinde veya zihnin en dinç olduğu zamanda zirvededir; okuma ve kavrama ise günün ilerleyen saatlerinde daha rahat sürdürülür.\n\n• Matematik, Geometri, Fizik gibi yüksek işlem yoğunluklu dersleri günün ilk verimli saatlerine yerleştir.\n• Türkçe, Tarih, Coğrafya, Din/Felsefe veya Biyoloji konu tekrarlarını öğleden sonra veya akşam bloklarına al.\n• Yorucu bir sayısal bloğun ardından kısa bir mola verip sözel/paragraf bloğuna geçmek zihinsel yorgunluğu dengeler.',
  },
  {
    mesajId: 27,
    kategori: 'program',
    baslik: 'Okul yazılı haftalarıyla genel sınav hazırlığını nasıl dengelemeliyim?',
    cevapMetni:
      'Okul notları (OBP) ve dönem sınavları da üniversite ve lise yerleştirmesinde doğrudan etkilidir; bu yüzden ikisini rakip değil birbirini besleyen iki süreç olarak görmelisin.\n\n• Yazılılardan 10 gün önce programındaki ders dağılımını o haftanın yazılı konularına göre geçici olarak kaydır.\n• Okul yazılısına çalışırken yalnızca ezber yapma; işlediğin konunun TYT/AYT testlerinden de 1–2 test çözerek çift kazanç sağla.\n• Yazılı haftası boyunca genel deneme sayısını geçici olarak azaltıp yazılılar biter bitmez normal rutine dön.',
  },
  {
    mesajId: 28,
    kategori: 'program',
    baslik: 'Konu çalışma ile soru çözümü arasındaki süre oranı ne olmalı?',
    cevapMetni:
      'Öğrencilerin yaptığı en yaygın hatalardan biri vaktin %80’ini video izleyip renkli notlar çıkarmaya harcamaktır. Bilgi pasif okumayla değil, soru üzerinde zorlanıp geri bildirim alarak yerleşir.\n\n• İlk kez öğrenilen bir konuda oran yaklaşık %40 konu/örnek inceleme + %60 soru çözümü olmalıdır.\n• Konu oturup tekrar aşamasına geçtiğinde bu oran %15 özet kontrolü + %85 karışık soru ve branş denemesine dönmelidir.\n• Video izlerken durdur-çöz tekniğini kullan: hocanın çözdüğü soruyu önce kendin dene, sonra çözümü izle.',
  },
  {
    mesajId: 29,
    kategori: 'program',
    baslik: 'Tekrar günlerini haftalık programa nasıl yerleştirmeliyim?',
    cevapMetni:
      'Yeni konu işleyip hiç geriye bakmamak delik bir kovaya sürekli su doldurmaya benzer. Aralıklı tekrar (spaced repetition) planlı olmadığında önceki aylar hızla silinir.\n\n• Her haftanın 1 gününü veya Cumartesi/Pazar’dan toplam 2–3 bloğu "Sadece Tekrar ve Hata Defteri" bloğu olarak ayır.\n• Yeni bitirdiğin bir konuyu 1 gün sonra 15 dk, 7 gün sonra 1 test ve 30 gün sonra karışık denemeyle mutlaka yokla.\n• Tekrar yaparken defteri baştan sona okumak yerine boş bir kâğıda ana başlıkları yazıp sonra test çöz.',
  },
  {
    mesajId: 30,
    kategori: 'program',
    baslik: 'Yaptığım programa sadece 2-3 gün uyabiliyorum, sonra bozuluyor',
    cevapMetni:
      'Programın 3. günde bozuluyorsa sorun senin iraden değil, programın fazla idealist ve sıfır esneklikle hazırlanmış olmasıdır.\n\n• En yüksek enerjili gününü baz alarak değil, normal yorgun bir gününde gerçekten yapabileceğin süreyi temel alarak plan kur.\n• Programında saat saat dakikalık (17:00-17:50 gibi) katı zincirler yerine tamamlanacak "blok sırası" kullan; bir saat kayınca tüm gün çöpe gitmesin.\n• Haftalık planında mutlaka 1 veya 2 tane "Tampon / Telafi Bloğu" bırak ki beklenmedik işlerde zincir kırılmasın.',
  },
  {
    mesajId: 31,
    kategori: 'program',
    baslik: 'Çok fazla ders birikti, sıfırdan toparlanma planı nasıl yapılır?',
    cevapMetni:
      'Onlarca birikmiş konuyu aynı listeye yazıp her gün bakmak yalnızca suçluluk üretir. Toparlanma için acil durum önceliklendirmesi (triyaj) şarttır.\n\n• Tüm konuları 3 gruba ayır: 1) Diğer konuların temeli olanlar (ör. Üslü-Köklü, Denklemler, Temel Kavramlar), 2) Çok soru çıkanlar, 3) Az çıkan detaylar.\n• Önce yalnızca 1. gruptaki temel konuları 2 haftalık mini kampa al; bunlar açılınca diğer konular hızlanır.\n• Her gün yeni bir konu yüklemek yerine 1 eski açık kapatma + 1 güncel takip dengesiyle ilerle.',
  },
  {
    mesajId: 32,
    kategori: 'program',
    baslik: 'Sabah erken saatte mi yoksa gece geç saatte mi çalışmak daha verimli?',
    cevapMetni:
      'Biyolojik ritim kişiden kişiye bir miktar değişse de önemli olan toplam kaliteli uyku süresi ve sınav saatine uyumluluktur.\n\n• Gerçek sınavların neredeyse tamamı sabah 10:00 sularında yapılır; beynini sabah saatlerinde en yüksek performansa alıştırmak büyük avantajdır.\n• Gece 01:00–02:00’ye kadar çalışmak derin uyku fazını kısalttığı için gün içinde öğrendiklerinin hafızaya yazılmasını bozar.\n• Gece daha rahat odaklanıyorsan en geç 23:30–00:00’da kalemi bırakıp sabah 07:00–07:30 uyanışına geçmen uzun vadede çok daha verimlidir.',
  },
  {
    mesajId: 33,
    kategori: 'program',
    baslik: 'Haftada kaç tane genel deneme çözmek gerekir?',
    cevapMetni:
      'Konu temeli oturmadan her gün genel deneme çözmek yalnızca yanlışlarını ezberlemene ve moralinin bozulmasına yol açar; öte yandan hiç deneme çözmemek de sınav pratiğini köreltir.\n\n• Hazırlığın ilk ve orta dönemlerinde (konuların %50’sinin altındaysan) 2 haftada 1 veya haftada 1 genel deneme idealdir.\n• Konular %70 seviyesini geçtiğinde haftada 1–2 tam deneme + 2–3 branş denemesi temposuna çıkabilirsin.\n• Önemli kural: Analizini yapıp yanlış sorularını çözmediğin hiçbir denemeden sonra yenisine geçme.',
  },
  {
    mesajId: 34,
    kategori: 'program',
    baslik: 'Branş denemelerini haftalık plana ne zaman eklemeliyim?',
    cevapMetni:
      'Branş denemeleri süre yönetimini ve tek ders içindeki konu geçiş hızını ölçen en güçlü antrenman aracıdır.\n\n• Bir dersin konularının yaklaşık %60–70’i bittiğinde haftada 2 adet branş denemesi eklemeye başlayabilirsin.\n• Türkçe ve Sosyal branş denemelerine daha erken başlanabilir çünkü okuma/yorum becerisi süreçle gelişir.\n• Branş denemelerini mutlaka gerçek sınavdakinden %10 daha kısa bir süre tutarak çözüp ardından hemen yanlış analizini yap.',
  },
  {
    mesajId: 35,
    kategori: 'program',
    baslik: 'Tek bir kaynağa mı bağlı kalmalıyım, birden fazla kitap mı çözmeliyim?',
    cevapMetni:
      'Aynı anda 4 farklı soru bankasını açıp her birinden ilk 2 testi çözmek dağınıklık ve yarım kalmışlık hissi yaratır.\n\n• Aynı konu için başlangıçta 1 temel-orta kaynak + 1 orta-ileri kaynak toplamda 2 kitap idealdir.\n• İlk kitaptan konuyu tamamen tarayıp yanlışlarını incelemeden ikinci kitaba geçme.\n• 3. veya 4. kaynak ihtiyacı genellikle yalnızca en çok zorlandığın veya çok soru çıkan ana derslerde (ör. Matematik/Türkçe) gerekir.',
  },
  {
    mesajId: 36,
    kategori: 'program',
    baslik: 'Video ders izlemek çok vaktimi alıyor, nasıl hızlandırabilirim?',
    cevapMetni:
      'Tüm gün pasif biçimde arka arkaya video izlemek "çalışıyormuş gibi hissetme" yanılgısı yaratır ama tek başına soru çözdürmez.\n\n• Videoları zaten bildiğin giriş kısımlarında 1.5x hızında izle, önemli örneklerde normal hıza dön.\n• Her 20 dakikalık videodan sonra ekranı kapat ve kendi özet cümlelerini yazıp 1 test çözmeden sıradaki videoya geçme.\n• Aynı konuyu 3 farklı hocadan arka arkaya dinlemek yerine 1 hocadan netleştirip vaktini soru çözümüne aktar.',
  },
  {
    mesajId: 37,
    kategori: 'program',
    baslik: 'Yaz tatilini veya ara tatili planlarken nelere dikkat etmeliyim?',
    cevapMetni:
      'Tatiller hem bir önceki dönemin açıklarını kapatmak hem de okul açıkken zorlanacağın temel konuları önden halletmek için altın fırsattır.\n\n• Tatilin ilk 1–2 gününü tamamen dinlenmeye ayırıp zihnini boşalt; yorgun başlayan kamp 4. günde söner.\n• Tatildeki çalışmayı sabah 09:00–13:30 arasına yerleştir ki öğleden sonra ve akşam sosyal hayatına vakit kalsın.\n• Tatil sonu için "Matematik İlk 10 Konu + Paragraf Rutini bitti" gibi net ve ölçülebilir 2 hedef koy.',
  },
  {
    mesajId: 38,
    kategori: 'program',
    baslik: 'Hem eski sınıf temelim eksik hem güncel konuları yetiştirmem gerekiyor',
    cevapMetni:
      '9–10. sınıf veya temel eksikleri varken 11–12. sınıf güncel konularını tamamen ihmal etmek okul başarısını ve ilerlemeyi zorlaştırır; ikisini paralel yürütmelisin.\n\n• Günlük vaktinin %60’ını güncel okul/sınav konularına, %40’ını ise güncel konunun dayandığı eski temellere ayır.\n• Örneğin bugün Logaritma veya Fonksiyon işliyorsan, akşam bloğuna 25 dk Üslü-Köklü temel tekrarı koy.\n• Hafta sonlarını eski sınıf temellerini sırayla kapattığın sabit tekrar alanı haline getir.',
  },
  {
    mesajId: 39,
    kategori: 'program',
    baslik: 'Hasta olduğum veya ailevi bir iş çıktığı gün planı nasıl telafi etmeliyim?',
    cevapMetni:
      'Hayat her zaman takvime göre akmaz; hastalık veya zorunlu durumlarda önemli olan kayıp günü ertesi günün üzerine yıkmamaktır.\n\n• Hastalık veya aksaklık gününü doğrudan sil ve kendini zorlayıp verimsiz saatler geçirme.\n• Ertesi gün kaldığın dersleri aynı ağırlıkla yüklemek yerine sonraki 4 günün programına 20’şer dakikalık küçük eklemelerle dağıt.\n• Tamamlayamadığın blokları takvimden silmek veya yeniden üretmek psikolojik yükü temizlemeni sağlar.',
  },
  {
    mesajId: 40,
    kategori: 'program',
    baslik: 'Günlük hedefi kaç saat / kaç soru üzerinden koymak daha doğru?',
    cevapMetni:
      'Sadece "günde 300 soru" hedefi koymak seni aceleyle kolay soruları çözmeye iter; sadece "8 saat" hedefi de masada dalıp gitmeye yol açabilir.\n\n• En sağlıklı ölçü birimi "odaklı blok sayısı"dır (ör. bugün 4 x 50 dk tam odaklı blok).\n• Her bloğun içine somut bir görev tanımla: örneğin "1. blok: Türev 2 test + yanlış incelemesi".\n• Kaliteli 4 odaklı blok içinde çözülen 120 zor ve analiz edilmiş soru, dağınık 8 saatte çözülen 300 kolay sorudan kat kat değerlidir.',
  },

  // ==========================================================
  // 41-60: KAYGI
  // ==========================================================
  {
    mesajId: 41,
    kategori: 'kaygi',
    baslik: 'Sınav kaygım var, çalışırken bile kalbim hızlanıyor',
    cevapMetni:
      'Sınav kaygısı beynin sınavı fiziksel bir tehdit gibi algılayıp adrenalin salgılamasından kaynaklanır. Bu tepki senin zayıf olduğunu değil, hedefini önemsediğini gösterir.\n\n• Nefesle fizyolojini sakinleştir: 4 saniye burundan nefes al, 4 saniye tut ve 6–7 saniyede ağızdan yavaşça ver (bunu 4 kez tekrarla).\n• "Sınavı ya kazanamazsam" düşüncesi sonucu kontrol etme isteğidir; oysa şu an kontrol edebildiğin tek şey önündeki 25 dakikalık bloktur.\n• Derse başlamadan önceki 1 dakikalık derin nefes rutini kalp atışını ve kortizolü belirgin biçimde düşürür.',
  },
  {
    mesajId: 42,
    kategori: 'kaygi',
    baslik: 'Deneme netlerim yükselmiyor, haftalardır aynı yerde sayıyor',
    cevapMetni:
      'Öğrenme doğrusal bir çizgi gibi değil, merdiven basamakları gibi ilerler. Beyin yeni öğrendiklerini arka planda birbirine bağlarken netler birkaç hafta sabit görünebilir, ardından bir anda 5–8 net sıçrama olur.\n\n• Netin sabit kalmasının en sık sebebi her denemede aynı 2–3 hata türünün tekrarlanmasıdır.\n• Son 3 denemeni yan yana koyup en çok boş/yanlış çıkan ortak 3 konuyu daire içine al.\n• Önümüzdeki 7 gün yalnızca bu 3 konuyu ve dikkat hatalarını hedeflediğinde plato evresi kırılır.',
  },
  {
    mesajId: 43,
    kategori: 'kaygi',
    baslik: 'Ailemin yüksek beklentisi beni çok strese sokuyor',
    cevapMetni:
      'Aileler çoğu zaman kendi kaygılarını ve sana duydukları inancı "yüksek beklenti" veya sık soru sorma şeklinde yansıtabilir; bu durum öğrencide yetersizlik ve baskı hissi doğurur.\n\n• Ailenle gergin bir tartışma anında değil, sakin bir akşamda oturup haftalık çalışma planını ve düzenli çabanı açıkça paylaş.\n• Süreç odaklı iletişim kur: "Bu hafta hedefimdeki şu 3 konuyu tamamladım" demek yalnızca "kaç net yaptın?" gerilimini azaltır.\n• Unutma: emek senin emeğin ve değerin hiçbir sınav puanıyla ölçülemez.',
  },
  {
    mesajId: 44,
    kategori: 'kaygi',
    baslik: 'Sınavda süre yetmeyecek diye panik oluyorum',
    cevapMetni:
      'Süre kaygısı genellikle saatsiz test çözmekten ve tek bir soruda fazla inatlaşmaktan doğar. Sınav bir hız yarışından çok "zamanı verimli yatırma" stratejisidir.\n\n• Evde çözdüğün her testte mutlaka kronometre aç ve kendini süre baskısına yavaşça alıştır.\n• Bir soruya 90 saniye baktığında çözüm yolu açılmadıysa yanına soru işareti koy ve hemen geç; buna "Turlama Tekniği" denir.\n• İlk turda tüm kolay ve orta soruları topladığında zihnin rahatlar; ikinci turda zor sorulara çok daha sakin ve hızlı dönersin.',
  },
  {
    mesajId: 45,
    kategori: 'kaygi',
    baslik: 'Çalıştığım konuları çok çabuk unutuyorum, aklımda kalmıyor',
    cevapMetni:
      'Yeni öğrenilen bilginin ilk 24 saat içinde büyük bölümünün silinmesi (Ebbinghaus Unutma Eğrisi) tamamen biyolojik ve normal bir durumdur; hafızanın bozuk olduğunu göstermez.\n\n• Pasif okumayı bırakıp konuyu bitirdikten sonra kitabı kapat ve aklında kalanları boş kâğıda 5 dakikada dök.\n• Konudan 1 gün sonra 15 dakikalık mini test, 1 hafta sonra 1 karma test çözmek bilgiyi kalıcı belleğe mühürler.\n• Formülleri veya kavramları yalnızca okuyarak değil, sorunun üstünde uygulayarak hatırlamaya çalış.',
  },
  {
    mesajId: 46,
    kategori: 'kaygi',
    baslik: 'Sınav anında bildiğim soruları bile heyecandan yanlış okuyorum',
    cevapMetni:
      'Yüksek heyecan anında göz satırları hızlı tarar ve "değildir, yanlıştır, en az, kesinlikle" gibi kritik kök kelimeleri atlar.\n\n• Soru kökünü okurken mutlaka kalem ucuyla takip et ve olumsuz eklerin veya birimlerin altını yuvarlak içine al.\n• Her yeni sayfaya geçerken 3 saniyelik mikro mola ver, omuzlarını gevşet ve bir nefes al.\n• Cevabı bulduktan sonra işaretlemeden önce 2 saniye boyunca "Soru benden x’i mi yoksa 2x’i mi istiyor?" kontrolünü alışkanlık haline getir.',
  },
  {
    mesajId: 47,
    kategori: 'kaygi',
    baslik: 'Evde çözerken yapabildiğim soruları denemede yapamıyorum',
    cevapMetni:
      'Evde genellikle tek bir konunun testini açtığın için hangi formülü kullanacağını zaten biliyorsun; denemede ise 20 farklı konu karışık gelir ve beyin önce konuyu teşhis etmek zorundadır.\n\n• Evde sadece tek konulu soru bankası çözmeyi azaltıp haftada en az 2 kez "karışık konu testi" çöz.\n• Çalışırken masada tam sessizlik ve süre şartı uygula; müzikle veya çay-kahve molası vererek çözdüğün test gerçek sınav ortamını simüle etmez.\n• Deneme başında bildiğin ilk 3 soruyu çözüp tempo tutturduktan sonra karma sorulara geçmen zihni açar.',
  },
  {
    mesajId: 48,
    kategori: 'kaygi',
    baslik: 'Yanlış sayım çok çıktığında moralim çok düşüyor, özgüvenim gidiyor',
    cevapMetni:
      'Evde ve denemede yapılan her yanlış aslında sınav günü aynı hatayı yapmanı engelleyen değerli bir sigortadır. Hiç yanlış yapmadan ilerlemek mümkün değildir.\n\n• Yanlışlarını "beceriksizlik" diye etiketlemek yerine bir mühendis gibi "hata türü" olarak sınıflandır.\n• Bir testte 5 yanlışın 3’ü dikkat hatasıysa konuyu aslında biliyorsun demektir; bu farkındalık özgüvenini hızla toplar.\n• Yanlış çözdüğün sorunun doğrusunu öğrenip 3 gün sonra tekrar çözebildiğinde o soru artık kalıcı netine dönüşür.',
  },
  {
    mesajId: 49,
    kategori: 'kaygi',
    baslik: 'Sınav yaklaştıkça uyku düzenim bozuluyor ve stresli rüyalar görüyorum',
    cevapMetni:
      'Yüksek zihinsel yorgunluk ve gece yatmadan önce yapılan yoğun ders/ekran kullanımı beynin gevşemesini engeller; stresli rüyalar da aşırı uyarılmış zihnin yan etkisidir.\n\n• Yatmadan en az 45 dakika önce ders çalışmayı ve sosyal medya/deneme neti bakmayı bırak.\n• Gece yatmadan önce yarın yapacağın 3 işi küçük bir kâğıda yaz; beyin "bunu unutmamalıyım" stresini kâğıda devredip uykuya geçer.\n• Ilık duş, loş ışık ve 5 dakikalık yavaş nefes egzersizi uyku kalitesini hızla düzeltir.',
  },
  {
    mesajId: 50,
    kategori: 'kaygi',
    baslik: 'Mükemmeliyetçilik yüzünden bir testi hatasız bitirmeden geçemiyorum',
    cevapMetni:
      'Her soruyu ilk seferde %100 doğru yapma beklentisi öğrenme hızını yavaşlatır ve en küçük zorlukta pes etme eğilimi yaratır.\n\n• Test çözmek sınavda sergilemek değil, antrenman yapmaktır; antrenmanda düşmek serbesttir.\n• Bir konudan %80 doğruluk oranına ulaştığında diğer konuya geçip, o %20’lik eksikleri haftalık tekrar gününde kapat.\n• İlerlemenin mükemmellikten daha önemli olduğunu unutma; tamamlanan eksiksiz olmayan plan, yarım kalan mükemmel plandan üstündür.',
  },
  {
    mesajId: 51,
    kategori: 'kaygi',
    baslik: 'Denemede arka arkaya 3 soru boş bırakınca moralim çöküyor',
    cevapMetni:
      'Sınavlarda bazen seçici ve en zor sorular arka arkaya dizilir. Arka arkaya 3 soruda takılmak senin o gün kötü olduğun değil, sınavın o sayfasının zor olduğu anlamına gelir.\n\n• Arka arkaya 2 soru yapamadığında kalemi masaya 5 saniye bırak, derin nefes al ve sayfayı çevir.\n• Zihninde "Sınav burada bitmedi, önümdeki sayfada kolay sorular bekliyor" diyerek kendini sıfırla.\n• En iyi dereceleri yapan öğrenciler bile ilk turda 8–10 soruyu boş bırakıp 2. turda geri dönerek çözer.',
  },
  {
    mesajId: 52,
    kategori: 'kaygi',
    baslik: 'Sınavda başarısız olursam hayatım biter gibi hissediyorum',
    cevapMetni:
      'Sınavı tüm hayatının tek ve geri dönüşsüz kapısı olarak görmek beynine "ölüm kalım tehlikesi" sinyali gönderir; bu kadar büyük baskı altında kimse rahat düşünemez.\n\n• Sınav çok önemli bir dönüm noktasıdır ama insan değerini, zekânı veya mutlu bir gelecek kurma gücünü belirleyen tek kriter değildir.\n• Çevrende farklı yollardan başarılı olmuş insanların hikâyelerini hatırlamak üzerindeki aşırı yükü gerçekçi düzeye indirir.\n• Aşırı anlam yüklemek performansı düşürür; elinden gelenin en iyisini yapmaya odaklanmak ise seni özgürleştirir.',
  },
  {
    mesajId: 53,
    kategori: 'kaygi',
    baslik: 'Öğretmenlerimin veya arkadaşlarımın önündeki sıralamamdan utanıyorum',
    cevapMetni:
      'Sınıf ya da kurs içi sıralamalarda düşük çıkmak gurur kırıcı gelebilir ama deneme sıralamaları geçici anlık fotoğraflardır; asıl yarış yılın sonunda verdiğin toplam emektir.\n\n• İlk dönem sıralamaları ile yıl sonu yerleştirme sonuçları arasında çok büyük yer değiştirmeler olması çok yaygındır.\n• Başkalarının önünde kötü görünme korkusuyla soru sormaktan çekinirsen öğrenme fırsatını kaçırırsın.\n• Öğretmenler çaba gösterip soru getiren öğrenciye her zaman saygı duyar; utancı bir kenara bırakıp eksiklerinin üzerine git.',
  },
  {
    mesajId: 54,
    kategori: 'kaygi',
    baslik: 'Sürekli sosyal medyadaki yüksek net paylaşımlarına bakıp panikliyorum',
    cevapMetni:
      'Sosyal medyada yalnızca en yüksek netler, abartılı çalışma saatleri ve estetik masalar paylaşılır; kimse 40 netlik kötü denemesini veya bunaldığı günü aynı sıklıkla yayınlamaz.\n\n• Sosyal medya algoritmaları karşılaştırma ve yetersizlik hissi üzerinden dikkatini çeker; bu paylaşımlar gerçek ortalamayı yansıtmaz.\n• Sınav sürecinde seni gereksiz paniğe sokan "sınav/net paylaşım" hesaplarını sessize al veya takipten çık.\n• Başkalarının netlerini izleyerek geçirdiğin 30 dakikayı kendi 15 soruna harcamak gerçek netini artırır.',
  },
  {
    mesajId: 55,
    kategori: 'kaygi',
    baslik: 'Sınav salonunda ellerim terliyor, zihnim bir anda boşalıyor',
    cevapMetni:
      'Zihin donması (blanking out) genellikle yüksek adrenalin nedeniyle beynin hafıza geri çağırma merkezinin geçici olarak yavaşlamasından olur; bilgiler silinmemiştir, sadece erişim kapısı sıkışmıştır.\n\n• Böyle bir an yaşadığında 10 saniye kitapçıktan başını kaldırıp salonun uzak bir köşesine bak.\n• Ayak tabanlarını yere sıkıca bas, bir yudum su iç ve 3 kez yavaşça nefes ver (bedeni şimdiki ana döndürme tekniği).\n• Ardından çözmesi en kolay bulduğun 1–2 soruyu bularak çöz; başarı hissi geldiğinde bellek akışı anında açılır.',
  },
  {
    mesajId: 56,
    kategori: 'kaygi',
    baslik: 'Konu bitti sanıyorum ama denemede farklı soru tipi görünce telaşlanıyorum',
    cevapMetni:
      'Standart test kitaplarındaki kalıplara alıştıktan sonra ÖSYM/MEB tarzı yorum sorusu görmek şaşırtıcı gelebilir; bu bilgisizlik değil, soru çeşidi eksikliğidir.\n\n• Soru çözerken "Bu soruyu hangi kuraldan çözdüm?" demek yerine "Sorunun benden kurmamı istediği mantık ne?" diye sor.\n• Farklı soru tipleri gördüğünde paniklemek yerine o soruyu "yeni tanıştığım kalıp" diye işaretleyip çözüm mantığını öğren.\n• Konu bittikten sonra mutlaka geçmiş yıl çıkmış sorularını ve MEB tarzı kaynakları taramak sürprizleri ortadan kaldırır.',
  },
  {
    mesajId: 57,
    kategori: 'kaygi',
    baslik: 'Çok ders çalışınca bile "yeterince çalışmadım" kaygısı peşimi bırakmıyor',
    cevapMetni:
      'Belirsiz hedeflerle çalışan öğrenciler ne kadar saat çalışırsa çalışsın içsel tatmin yaşayamaz; çünkü "yeterli" kavramının bir sınırı tanımlanmamıştır.\n\n• Güne başlamadan önce "Bugün şu 4 blok bittiğinde görevimi başarıyla tamamlamış olacağım" diyerek net bitiş çizgisi koy.\n• Tamamladığın blokları görsel olarak işaretle; beyin somut bitiş görmediğinde sürekli açık görev uyarısı üretir.\n• Dinlenme saatinde de "çalışmam gerekiyordu" düşüncesi gelirse kâğıttaki tamamlanmış hedeflerine bakarak kendini doğrula.',
  },
  {
    mesajId: 58,
    kategori: 'kaygi',
    baslik: 'Sınavdan önceki son 1 hafta ne yapacağımı bilmiyorum, stres artıyor',
    cevapMetni:
      'Son hafta yeni ve ağır konular öğrenmeye çalışmak kafa karışıklığını ve paniği artırır; son hafta hız ve zihinsel dinginlik haftasıdır.\n\n• Son 5–7 günde yalnızca daha önce hazırladığın özet notlara, yanlış defterine ve çıkmış sorulara göz at.\n• Sınavdan 2 gün önce deneme çözmeyi bırak; o saatlerde zihnini yormayacak hafif yürüyüş ve uyku düzeni uygula.\n• Sınav çantanı, kimliğini ve belgelerini 2 gün önceden hazırla ki son akşam telaşı yaşanmasın.',
  },
  {
    mesajId: 59,
    kategori: 'kaygi',
    baslik: 'Baş ağrısı ve mide bulantısı gibi fiziksel stres belirtileri yaşıyorum',
    cevapMetni:
      'Yoğun sınav stresi otonom sinir sistemini etkileyerek mide krampları, baş ağrısı, omuz tutulması ve iştahsızlık gibi gerçek fiziksel belirtilere yol açabilir.\n\n• Öncelikle yeterli su içtiğinden, uzun süre aç kalmadığından ve ekran/kitap duruşunun boynunu kasmadığından emin ol.\n• Her gün 15 dakika hafif esneme ve açık havada yürüyüş omuz ve boyun gerginliğini çözer.\n• Fiziksel şikâyetler uzun süre devam ediyorsa mutlaka bir doktora ve okul rehber öğretmenine danışmaktan çekinme.',
  },
  {
    mesajId: 60,
    kategori: 'kaygi',
    baslik: 'Hedef bölümü veya okulu kazanamama korkusunu nasıl yönetebilirim?',
    cevapMetni:
      'Tek bir sonuca aşırı bağlanmak tüm yıl boyunca yüksek kortizol altında çalışmana neden olur. Oysa sağlıklı hazırlık hem hedefe yürümeyi hem de duygusal esnekliği birlikte taşır.\n\n• Hedefine ulaşmak için günlük en iyi çabayı gösterirken, değerinin bu hedefle sınırlı olmadığını kendine hatırlat.\n• Korkunun kendisiyle savaşmak yerine onu "daha dikkatli çalışmam için bir uyarı" olarak kabul edip masandaki küçük adıma dön.\n• Geçmişte zorlandığın ama üstesinden geldiğin başarıları küçük bir listede tutup kaygın yükseldiğinde oku.',
  },

  // ==========================================================
  // 61-80: ODAK
  // ==========================================================
  {
    mesajId: 61,
    kategori: 'odak',
    baslik: 'Telefona ve sosyal medyaya bakmadan duramıyorum',
    cevapMetni:
      'Araştırmalar, telefon kapalı bile olsa masanın üzerinde ve görüş alanında durduğunda beynin bilişsel kapasitesinin yaklaşık %10–15’ini "ona bakmama çabasına" harcadığını gösteriyor.\n\n• Odak Modu’nu başlattığında telefonu başka bir odaya koy veya okul çantanın en alt gözüne yerleştir.\n• Bilgisayardan çalışıyorsan yalnızca ders sekmelerini açık bırak ve bildirimleri "Rahatsız Etme" moduna al.\n• İlk 10 dakika elinin telefona gitmek istemesi doğaldır; o dürtüye sadece 3 dakika dayanırsan odak kendiliğinden derinleşir.',
  },
  {
    mesajId: 62,
    kategori: 'odak',
    baslik: 'Çalışırken aklıma sürekli başka şeyler geliyor, hayallere dalıyorum',
    cevapMetni:
      'Çalışma sırasında beyin yeni uyaran bulamayınca ertelenmiş işleri, günlük sohbetleri veya gelecek senaryolarını hatırlatmaya başlar; bu zihnin doğal gezinme modudur.\n\n• Yanına boş bir "Dikkat Çöp Kutusu" kâğıdı koy: aklına gelen her şeyi (şuna mesaj atacağım, şu videoya bakacağım) 2 kelimelik not olarak oraya yaz ve molaya bırak.\n• Zihin o işin unutulmayıp kâğıda kaydedildiğini görünce alarm vermeyi keser ve yeniden soruya döner.\n• Hayale daldığını fark ettiğin an kendine kızmadan yavaşça kalemi kâğıda dokundurup son cümleyi yeniden oku.',
  },
  {
    mesajId: 63,
    kategori: 'odak',
    baslik: 'Müzik dinleyerek ders çalışmak doğru mu?',
    cevapMetni:
      'İnsan beyninin dil işleme merkezi aynı anda hem Türkçe sözlü bir şarkıyı işleyip hem de okuduğu paragrafı veya problem metnini tam verimle analiz edemez.\n\n• Paragraf, sözel konular ve yeni nesil problem çözerken sözlü müzik kullanmak anlama hızını ve dikkatini %25–30 düşürür.\n• Tam sessizlikte sıkılıyorsan Odak Modu’ndaki Yağmur Sesi, Kafe Ortamı veya Sınav Ortamı gibi sözsüz sesleri tercih et.\n• Alışkanlık kırarken birkaç gün zorlansan da sessiz veya sözsüz ortamda çalışma hızın belirgin şekilde artacaktır.',
  },
  {
    mesajId: 64,
    kategori: 'odak',
    baslik: 'Ekrana veya kitaba bakarken gözlerim ve boynum çok ağrıyor',
    cevapMetni:
      'Uzun süre başı öne eğerek kitap okumak boyun omurlarına binen yükü katlar; ekrana aralıksız bakmak ise göz kırpma sayısını yarıya düşürerek kuruluk ve baş ağrısı yapar.\n\n• 20-20-20 kuralını uygula: her 20 dakikada bir 20 saniye boyunca en az 6 metre uzağa (pencereden dışarı) bak.\n• Kitabı veya tableti düz masaya yatırmak yerine hafif eğimli bir kitap standıyla göz hizasına yaklaştır.\n• Her blok sonundaki Akıllı Mola egzersizini açarak boyun, omuz ve göz kaslarını düzenli olarak rahatlat.',
  },
  {
    mesajId: 65,
    kategori: 'odak',
    baslik: 'Mola verdiğimde bir daha masaya geri oturamıyorum',
    cevapMetni:
      'Bunun başlıca sebebi molada telefona, kısa videolara (Reels/Shorts/TikTok) veya bilgisayar oyunlarına dalmaktır. Hızlı dopamin veren ekranlar sonrası ders kitapları beyne aşırı sıkıcı gelir.\n\n• Mola boyunca kesinlikle kısa video akışı veya oyun açma; molayı "ekransız dinlenme" olarak tanımla.\n• Molada ayağa kalk, su iç, mutfaktan meyve/atıştırmalık al veya kısa bir pencere havası alıp esneme yap.\n• Mola sayacı 00:00’a gelmeden hemen önce masana dönmüş ol ve bloğu kesintiye uğratmadan devam ettir.',
  },
  {
    mesajId: 66,
    kategori: 'odak',
    baslik: 'Çalışma odam gürültülü veya masam çok dağınık, odaklanamıyorum',
    cevapMetni:
      'Görsel dağınıklık ve ani sesler beynin dikkat filtresini sürekli meşgul eder; masadaki her gereksiz eşya dikkatinden küçük bir parça çalar.\n\n• Çalışmaya başlamadan önce yalnızca 2 dakika ayırıp masanın üzerinden şu anki derse ait olmayan tüm kitap ve eşyaları kaldır.\n• Ev içi sesleri bastırmak için kulaklıkla düşük sesli beyaz gürültü / yağmur sesi açabilir veya kulak tıkacı kullanabilirsin.\n• Masa lambasının doğrudan kâğıda vurması ve arkadaki odanın loş kalması odak tüneli oluşturmanı kolaylaştırır.',
  },
  {
    mesajId: 67,
    kategori: 'odak',
    baslik: 'Soruyu okurken sonuna gelince başını unutuyorum, 3 kere okuyorum',
    cevapMetni:
      'Bu durum "çalışma belleğinin" o an başka düşüncelerle dolu olmasından ya da kelimeleri görsel olarak tarayıp anlamlandırmadan geçmekten kaynaklanır.\n\n• Okurken pasif göz gezdirme yerine kalem ucuyla önemli kısımların (özne, koşul, sayısal değer) altını çiz veya ok çıkar.\n• Uzun soruları tek parça gibi değil, cümle cümle bölerek ve her cümlenin yanına 2 kelimelik sembol/not yazarak oku.\n• Bu durum özellikle yorgunlukta ve uykusuzlukta artar; uykunu düzenleyip 10 dakikalık nefes/mola sonrası devam etmen hızla düzeltir.',
  },
  {
    mesajId: 68,
    kategori: 'odak',
    baslik: 'Video ders izlerken 10 dakika sonra uykum geliyor veya sekmeler açıyorum',
    cevapMetni:
      'Video izlemek tamamen pasif bir eylemdir; elin ve zihnin aktif üretim yapmadığında beyin enerji tasarrufuna geçer ve uyku basar veya başka sekme arar.\n\n• Videoyu tam ekran yap ve mutlaka elinde kalem + boş çalışma kâğıdı bulundur.\n• Hoca bir soru yazdığında videoyu durdur, önce kendin 2 dakika uğraş ve sonra izle; bu küçük eylem beyni anında uyanık tutar.\n• 1.25x veya 1.5x hızında izlemek yavaş anlatımdan kaynaklı dikkat kopmalarını azaltır.',
  },
  {
    mesajId: 69,
    kategori: 'odak',
    baslik: 'Çalışma sürem uzun ama gerçekte çok az soru çözebiliyorum',
    cevapMetni:
      'Masada geçen 3 saatin sonunda yalnızca 30 soru çözülmüşse aradaki boşluk "mikro dağılmalar" (telefona bakma, hayal kurma, sık su/tuvalet kalkışı) yüzünden erimiştir.\n\n• Bir çalışma bloğunun gerçek odak kalitesini ölçmek için Odak Modu sayacını kullan ve her dikkatin dağıldığında bunu dürüstçe kaydet.\n• "Bu 40 dakikada 25 soru çözeceğim" gibi somut ve süreli mini hedefler koymak tempoyu hızlandırır.\n• Süre tutmak gereksiz oyalanmayı kesip aynı sürede iki kat daha fazla iş çıkarmanı sağlar.',
  },
  {
    mesajId: 70,
    kategori: 'odak',
    baslik: 'Kütüphanede veya odak odasında arkadaşlarımla sohbete dalıyorum',
    cevapMetni:
      'Arkadaşlarla birlikte çalışmak doğru yönetildiğinde harika bir motivasyon kaynağıdır ama sınırsız sohbet olduğunda verimi sıfırlar.\n\n• Kütüphaneye giderken en başından anlaşın: "50 dakika kesinlikle konuşmuyoruz, 10 dakika birlikte çay/mola veriyoruz".\n• Masada doğrudan yan yana değil, birbirinizin ekranını/defterini görmeyecek şekilde çapraz veya ayrı sıralara oturun.\n• Eğer bir arkadaş ortamı sürekli sohbete dönüyorsa haftanın birkaç günü tek başına çalışmayı tercih etmekten çekinme.',
  },
  {
    mesajId: 71,
    kategori: 'odak',
    baslik: 'Yemek yedikten hemen sonra derse oturunca ağırlık çöküyor',
    cevapMetni:
      'Özellikle yüksek karbonhidratlı ve ağır bir öğün sonrası kan akışı sindirim sistemine yönelir ve kan şekerindeki ani dalgalanma beyinde uyuşukluk yapar.\n\n• Ağır yemekten hemen sonraki 30–40 dakikayı yeni ders bloğu değil, dinlenme veya hafif yürüyüş zamanı olarak ayır.\n• Çalışma öncesi ağır hamur işi ve şekerli gıdalar yerine protein, kuruyemiş veya dengeli hafif öğünler tercih et.\n• Yemek sonrası masaya döndüğünde ilk 25 dakikaya video veya okuma yerine aktif soru çözümü koymak ağırlığı kırar.',
  },
  {
    mesajId: 72,
    kategori: 'odak',
    baslik: 'Bilgisayardan PDF veya soru çözerken sürekli başka sekmelere geçiyorum',
    cevapMetni:
      'Tarayıcı aynı anda hem ders PDF’ini hem de eğlence/video dünyasını tek tık uzağında barındırdığı için dürtü kontrolünü çok zorlaştırır.\n\n• Ders çalışırken diğer tüm sosyal medya/video sekmelerini kapat veya yalnızca ders amaçlı ayrı bir tarayıcı profili oluştur.\n• Tarayıcıda tam ekran moduna (F11) geçmek sekme çubuğunu gizleyerek dürtüyü büyük oranda azaltır.\n• Mümkün olduğunda önemli deneme ve PDF’lerin çıktısını alıp kâğıt-kalemle çözmek hem odak hem sınav pratiği açısından daha sağlıklıdır.',
  },
  {
    mesajId: 73,
    kategori: 'odak',
    baslik: 'Aynı masada saatlerce oturmak beni bunaltıyor, yer değiştirmeli miyim?',
    cevapMetni:
      'Sabit bir çalışma masası odak koşullanması için iyidir ama gün boyu aynı dört duvar içinde kalmak zihinsel yorgunluğu ve bıkkınlığı artırabilir.\n\n• Sabah çalışma masanda sayısal çözdüysen, öğleden sonra kütüphane, çalışma odası veya evin farklı aydınlık bir köşesine geçebilirsin.\n• Farklı ortamlarda çalışmanın aynı zamanda hafıza ipuçlarını çeşitlendirip hatırlamayı kolaylaştırdığı bilinmektedir.\n• Ancak yatak üzerinde veya aşırı rahat koltuklarda ders çalışmaktan kaçın; duruş bozulduğunda dikkat de hızla düşer.',
  },
  {
    mesajId: 74,
    kategori: 'odak',
    baslik: 'Çalışırken sürekli saat kaç oldu, kaç dakika kaldı diye bakıyorum',
    cevapMetni:
      'Dakika saymak zihninin yaptığı işin içinde değil, "ne zaman kurtulacağım" beklentisinde olduğunu gösterir; zamanı izledikçe süre daha yavaş geçer.\n\n• Masa saati veya telefon ekranı sürekli gözünün önünde durmasın; Odak Modu sayacını başlattıktan sonra yalnızca odaklan ve bitiş uyarısını bekle.\n• Zaman yerine soru/görev sayısına odaklan: "30 soru bitene kadar saate bakmayacağım" kuralı akışa girmeni sağlar.\n• Eğer 15 dakikada bir saate bakıyorsan oturum süren sana şu an uzun geliyordur; blokları 25–30 dakikaya düşür.',
  },
  {
    mesajId: 75,
    kategori: 'odak',
    baslik: 'Uzun paragraf veya problem metinlerini okurken zihnim dağılıyor',
    cevapMetni:
      'Uzun metinler gözü korkuttuğunda beyin satırları anlamadan hızlıca sona atlamak ister ve metnin bütünlüğü kopar.\n\n• Paragrafı okurken "Bu yazar neye karşı çıkıyor veya neyi savunuyor?" sorusunu aktif olarak sorarak oku.\n• Her cümle veya iki satır sonunda zihninden 3 kelimelik özet geçir (ör. "teknoloji yararlı ama riskli").\n• Problem metinlerinde okuduğun her sayısal bilgiyi metin bitmeden hemen sorunun kenarına matematiksel ifadeye dönüştür.',
  },
  {
    mesajId: 76,
    kategori: 'odak',
    baslik: 'Evdekilerin içeri girip çıkması dikkatimi bölüyor, nasıl sınır koyabilirim?',
    cevapMetni:
      'Derin odaklandıktan sonra yalnızca 30 saniyelik bir konuşma bile beynin tekrar aynı derinliğe dönmesini 10–15 dakika geciktirebilir.\n\n• Ev halkıyla önceden net anlaşma yap: kapına küçük bir işaret veya "Odak bloğum 18:30’da bitiyor, molada görüşelim" notu as.\n• Aile bireylerinin çoğu ne zaman müsait olduğunu bilmediği için içeri girer; mola saatinde bizzat yanlarına uğramak müdahaleyi azaltır.\n• Ev şartları kesinlikle izin vermiyorsa okul kütüphanesi veya sessiz etüt ortamlarını günlük rutine ekle.',
  },
  {
    mesajId: 77,
    kategori: 'odak',
    baslik: 'Akşamları zihnim çok bulanık oluyor, okuduğumu anlamıyorum',
    cevapMetni:
      'Gün boyu alınan yüzlerce bilgi, okul dersleri ve ekran ışığı akşam saatlerinde "karar yorgunluğu" (decision fatigue) yaratır ve odak kalitesini düşürür.\n\n• Akşam saatlerinde sıfırdan zor konu veya karmaşık problem çözmek yerine günlük kısa özet tekrarları ve kelime/kavram kartları çalış.\n• Akşam masaya oturmadan önce 10 dakika soğuk suyla yüzünü yıkayıp açık havada derin nefes almak beyin sisini azaltır.\n• Saat 22:30 sonrasında zorlayıp verimsiz kalmaktansa erken uyuyup sabah zinde saatte çalışmak çok daha kârlıdır.',
  },
  {
    mesajId: 78,
    kategori: 'odak',
    baslik: 'İki saat çalıştıktan sonra başım ağrıyor ve tamamen kopuyorum',
    cevapMetni:
      'Hiç ara vermeden 2 saat kesintisiz zorlamak beyindeki glikoz/enerji tüketimini ve göz yorgunluğunu zirveye çıkarır; ağrı beynin "zorunlu mola" uyarısıdır.\n\n• Hiçbir zaman 50–60 dakikadan uzun tek blok yapma; yorulmayı beklemeden mola vermen toplam günlük dayanıklılığını iki katına çıkarır.\n• Çalışma sırasında yanında mutlaka su bulundur; hafif susuzluk (dehidrasyon) baş ağrısı ve odak düşüşünün en gizli sebebidir.\n• Oda havasını her iki blokta bir pencere açarak tazele; oksijen düşüklüğü doğrudan uyku ve baş ağrısı yapar.',
  },
  {
    mesajId: 79,
    kategori: 'odak',
    baslik: 'Sadece kolay derslere odaklanıp zor konulardan kaçıyorum',
    cevapMetni:
      'Beyin hemen doğru yapıp ödül aldığı kolay testleri sever; hata yaptığı zor konularda ise kaygı üretip başka derse kaçmanı sağlar.\n\n• "Önce Kurbağayı Ye" kuralını uygula: günün ilk bloğunu her zaman kaçtığın veya en zorlandığın konuya ayır.\n• Zor konuyu 20 soruluk dev hedef yerine "sadece 5 çözümlü soru inceleyeceğim" şeklinde küçük dilimlere böl.\n• En çok net kazandıran alanlar genellikle çoğu öğrencinin kaçtığı o orta-zor konulardır; küçük adımlar rakiplerinin önüne geçirir.',
  },
  {
    mesajId: 80,
    kategori: 'odak',
    baslik: 'Ders çalışma masasını sadece odaklanmaya nasıl alıştırırım?',
    cevapMetni:
      'Beyin mekânlarla davranışları doğrudan eşleştirir. Aynı masada saatlerce video izleyip oyun oynarsan, ders kitabı açtığında bile zihnin eğlence beklentisine girer.\n\n• Çalışma masanda sosyal medya, oyun veya uzun film izleme; bunları başka bir koltukta veya odada yap.\n• Masaya oturduğunda dikkatini dağıtan anlık bir ihtiyaç olursa bile masadan kalkıp başka yerde hallet; masan yalnızca "odak bölgesi" kalsın.\n• 2 hafta bu kuralı koruduğunda masaya oturduğun anda beynin otomatik olarak çalışma moduna geçtiğini hissedeceksin.',
  },

  // ==========================================================
  // 81-100: SINAV STRATEJİSİ
  // ==========================================================
  {
    mesajId: 81,
    kategori: 'sinav_strateji',
    baslik: 'Paragraf ve Türkçe hızımı ve doğruluk oranımı nasıl artırırım?',
    cevapMetni:
      'Paragraf becerisi son ay yüklenerek değil, düzenli günlük antrenmanla gelişen bir okuma refleksidir. Hem hız hem doğruluk aynı anda geliştirilebilir.\n\n• Her gün istisnasız 20–25 paragraf sorusunu süre tutarak (başlangıçta 30 dk, zamanla 22–24 dk hedefiyle) çöz.\n• Metnin tüm altını çizmek gözünü yorar ve hızını keser; yalnızca bağlaçları (ama, fakat, oysa) ve anahtar kavramları işaretle.\n• Önce soru kökünü oku, sonra metne geç; yanlış yaptığın sorularda "yazarın yerine kendi düşüncemi mi koydum?" diye kontrol et.',
  },
  {
    mesajId: 82,
    kategori: 'sinav_strateji',
    baslik: 'Matematikte konuyu biliyorum ama yeni nesil soruları çözemiyorum',
    cevapMetni:
      'Yeni nesil sorular aslında eski klasik kuralların günlük hayat hikâyesi veya şekil içine gizlenmiş halidir. Sorun bilgi eksikliği değil, metni matematik diline çevirme pratiğidir.\n\n• Her konuda önce temel-orta klasik işlem sorularıyla kuralı hızla uygulamayı oturt; işlem hızı olmadan yeni nesil yorar.\n• Yeni nesil sorularda verilen hikâyeyi okuyup küçük bir şema, tablo veya denklem haline getirmeden şıklara bakma.\n• Çözemediğin yeni nesil sorunun video/yazılı çözümünü izledikten sonra 2–3 gün içinde o soruyu tek başına sıfırdan tekrar çöz.',
  },
  {
    mesajId: 83,
    kategori: 'sinav_strateji',
    baslik: 'Fen veya Sosyal derslerini son aylara mı bırakmalıyım?',
    cevapMetni:
      'Fen veya Sosyal derslerini tamamen son 2 aya bırakmak hem büyük bir yığılma paniği yaratır hem de kolay net toplanabilecek soruları denemelerde boş bırakmana neden olur.\n\n• Tamamen ertelemek yerine haftalık programına her iki alandan 2 adet 25–30 dakikalık düzenli temas bloğu koy.\n• Özellikle Sosyal ve Fen’de çok çıkan temel konular erken bitirildiğinde deneme netlerin erken yükselir ve moralin artar.\n• Son aylarda bu dersler için sıfırdan konu değil, sadece hızlı branş denemesi ve nokta atışı tekrar yapmak yeterli olur.',
  },
  {
    mesajId: 84,
    kategori: 'sinav_strateji',
    baslik: 'Deneme sınavı analizini en doğru ve kalıcı nasıl yapmalıyım?',
    cevapMetni:
      'Denemeden çıkıp sadece net hesaplamak ve kitapçığı bir köşeye atmak vaktinin %80’ini çöpe atmak demektir; asıl gelişim sınav bittikten sonraki 45 dakikalık analizde gerçekleşir.\n\n• Her yanlış ve boş soruyu 3 etiketten biriyle işaretle: "Bilgi Eksiği", "Yorum/Pratik Eksiği" veya "Dikkat Hatası".\n• Bilgi eksiği çıkan sorunun konusunu hemen o hafta 25 dakikalık mini tekrar bloğuna ekle.\n• Doğru yaptığın ama çok uzun sürede veya şansa çözdüğün soruları da yanına işaret koyup çözüm yolunu kısaltmaya çalış.',
  },
  {
    mesajId: 85,
    kategori: 'sinav_strateji',
    baslik: 'Uykum çok düzensiz, gece geç saatlere kadar çalışmak faydalı mı?',
    cevapMetni:
      'Gün içinde çalıştığın tüm bilgiler hipokampusta geçici olarak tutulur; gece derin uyku (REM ve yavaş dalga uykusu) sırasında kalıcı kortekse aktarılır.\n\n• Uykudan kesip gece 02:30’a kadar çalışmak, gündüz öğrendiklerinin kalıcı hafızaya yazılmasını yarı yarıya azaltır.\n• Ertesi gün yorgun uyanınca hem dikkat hataların artar hem de yeni öğrenme hızın düşer.\n• Her gün aynı saatte yatıp kalkmak (ortalama 7–8 saat uyku) en az günde ekstra 1–2 saat verimli ders kadar puan kazandırır.',
  },
  {
    mesajId: 86,
    kategori: 'sinav_strateji',
    baslik: 'Sınavda hangi dersten başlamak daha mantıklı? Turlama tekniği nasıl uygulanır?',
    cevapMetni:
      'Sınav başlangıcındaki en önemli amaç ilk 15 dakikada heyecanı düşürüp beyni ısıtmaktır; bu yüzden başlangıç sırası mutlaka denemelerde test edilerek sabitlenmelidir.\n\n• Genellikle çoğu öğrenci okuma enerjisi tazeyken Türkçe ile başlayıp Sosyal/Fen ile hız kazanır, ardından tüm dikkatiyle Matematiğe geçer.\n• Sayısal odaklıysan ilk 10 dakikalık heyecandan kaçmak için kolay Matematik veya Sosyal/Fen ile ısınıp sonra Türkçeye geçmeyi de 3 denemede test edebilirsin.\n• Hangi sırayı seçersen seç "Turlama Tekniği"ni uygula: 1. turda kolay-orta tüm soruları al, çok uğraştıranlara "?" koyup 2. tura bırak.',
  },
  {
    mesajId: 87,
    kategori: 'sinav_strateji',
    baslik: 'Dikkat hatalarını (işlem hatası, yanlış okuma) nasıl sıfıra yaklaştırırım?',
    cevapMetni:
      'Dikkat hatası "kader" değil, düzeltilebilir alışkanlıkların sonucudur. Çoğunlukla zihinden işlem yapma, acele okuma ve dağınık kâğıt kullanımından doğar.\n\n• Basit işlemleri bile (ör. -3 x -4 veya parantez açma) zihinden değil, kalemle temizce kâğıda yazarak yap.\n• Sorunun boşluğuna karalama yaparken adım adım alt alta düzenli yaz ki gözün kendi yazında kaybolmasın.\n• Yanlış defterine sadece konu sorularını değil, yaptığın dikkat hatalarını da not al: "Birim çevirmeyi (cm -> m) unuttum" gibi uyarılar bir süre sonra sınavda seni frenler.',
  },
  {
    mesajId: 88,
    kategori: 'sinav_strateji',
    baslik: 'Yanlış defteri veya soru kutusu nasıl tutulmalı ve ne zaman tekrar edilmeli?',
    cevapMetni:
      'Çözemediğin bir sorunun cevabını hocaya sordurup bir daha hiç açmamak o sorudan %100 verim almanı engeller; aynı soru tipi 2 hafta sonra denemede yine kaçar.\n\n• Yanlış yaptığın kaliteli soruları kesip bir zarf/kutuya at veya fotoğrafını "Yanlışlar" klasörüne kaydet.\n• Sorunun arkasına yalnızca 1–2 cümlelik "Neden kaçırdım / kilit ipucu ne?" notunu ekle; uzun özet yazıp vakit kaybetme.\n• Her Pazar günü 30 dakikanı bu soruları kapatıp tekrar çözmeye ayır; üst üste 2 kez doğru çözdüğün soruyu kutudan çıkar.',
  },
  {
    mesajId: 89,
    kategori: 'sinav_strateji',
    baslik: 'İki şık arasında kaldığımda işaretlemeli miyim, boş mu bırakmalıyım?',
    cevapMetni:
      '4 yanlışın 1 doğruyu götürdüğü sınavlarda istatistiksel beklenti iki şık arasında %50 şansla pozitiftir; ancak bu her soruda rastgele işaretlemek anlamına gelmez.\n\n• Eğer 3 şıkkı bilgiyle kesin olarak elediysen ve iki şıktan biri aklına yatıyorsa genellikle işaretlemek uzun vadede artı net getirir.\n• Buna karşılık hiçbir fikrin olmadığı, sadece tahmin yürüttüğün soruları mutlaka boş bırak.\n• Kendi son 5 denemeni analiz et: 2 şık arasında kaldığın sorularda %50’nin üstünde doğruluk yakalıyorsan işaretle, altında kalıyorsan boş bırakma stratejini uygula.',
  },
  {
    mesajId: 90,
    kategori: 'sinav_strateji',
    baslik: 'Geometri sorularını göremiyorum, şekillere nereden başlamalıyım?',
    cevapMetni:
      'Geometride "görememek" doğuştan gelen bir yetenek eksikliği değildir; sadece temel kuralları şekil üzerinde arama alışkanlığının henüz oturmamasıdır.\n\n• Soruda verilen tüm açı, uzunluk, diklik ve paralellik bilgilerini şeklin üzerine aktarmadan çözüm aramaya başlama.\n• Her soru tipinde zihninden sırayla kontrol listesi geçir: "Açıortay var mı, ikizkenar çıkar mı, dik üçgen/benzerlik/ek çizim gerekir mi?"\n• Günde yalnızca 10–15 kaliteli geometri sorusu çözüp çözülemeyenlerin ek çizim mantığını incelemek 1 ayda görüşünü tamamen açar.',
  },
  {
    mesajId: 91,
    kategori: 'sinav_strateji',
    baslik: 'Problem sorularında denklem kurarken hep tıkanıyorum',
    cevapMetni:
      'Problem sorularında zorlanmanın sebebi genellikle sorunun tamamını okuyup tek seferde dev bir denklem kurmaya çalışmaktır.\n\n• Problem çözmenin altın kuralı bilinmeyen sayısını mümkün olduğunca az tutmaktır (ör. birine x, diğerine y yerine toplam-x veya 100x kullan).\n• Metni cümle cümle durdurarak matematiksel veriye çevir; örneğin kesir varsa paydaların EKOK’u kadar (ör. 12x) değer ver.\n• Günde 12–15 karma problem çözme rutini 3–4 hafta içinde denklem kurma hızını otomatiğe bağlar.',
  },
  {
    mesajId: 92,
    kategori: 'sinav_strateji',
    baslik: 'Fizik, Kimya ve Biyoloji derslerine farklı çalışma yöntemleri mi gerekir?',
    cevapMetni:
      'Üçü de Fen bilimleri olsa da her birinin sınavdaki soru karakteri ve öğrenme yöntemi birbirinden farklıdır.\n\n• Fizik: Kavram mantığını ve yorum sorularını anlamaya odaklan; formül ezberlemek yerine birim analizini ve günlük örnekleri kur.\n• Kimya: Mol, hesaplama ve tepkime temellerini işlem pratiğiyle oturt, periyodik özellikler ve organik/sözel ayrıntıları sık tekrar et.\n• Biyoloji: Görsel şemalar ve kavram haritalarıyla sistemleri birbirine bağla; detay istisnaları küçük not kartlarıyla haftalık yokla.',
  },
  {
    mesajId: 93,
    kategori: 'sinav_strateji',
    baslik: 'Tarih ve Coğrafya gibi bilgi ağırlıklı konuları unutmadan nasıl tutarım?',
    cevapMetni:
      'Sözel ve bilgi ağırlıklı dersleri bir oturuşta 3 saat okuyarak ezberlemeye çalışmak kısa sürede silinmeye yol açar; bu dersler sık ama kısa temaslarla kalıcılaşır.\n\n• Tarihte olayları tekil tarih ezberi yerine "sebep – gelişme – sonuç" zinciriyle bir hikâye gibi bağla.\n• Coğrafyada harita olmadan çalışma; dilsiz Türkiye ve Dünya haritası üzerinde iklim, dağ, akarsu ve boğazları kendin işaretle.\n• Bilgi soruları çözerken doğru şıkkın yanı sıra diğer 4 şıkkın da ne olduğunu kısaca hatırlamak tek soruda 5 konu tekrarı yaptırır.',
  },
  {
    mesajId: 94,
    kategori: 'sinav_strateji',
    baslik: 'Alanım dışındaki (ör. Sayısalcı için Sosyal / EA için Fen) derslere ne kadar vakit ayırmalıyım?',
    cevapMetni:
      'Ana alan derslerin her zaman omurgayı oluşturur ama TYT gibi ortak sınavlarda diğer alandan gelecek 6–10 ekstra net sıralamanı binlerce kişi öne taşır.\n\n• Ana alanındaki ağır konuları ihmal etmeden, haftalık toplam sürenin yaklaşık %15’ini yan alanın en kolay ve garanti soru çıkan konularına ayır.\n• Yan alanda derinlemesine tüm kitapları bitirmek yerine özet kamp + branş denemesi + çıkmış soru çizgisinde kal.\n• Denemelerde yan alan dersini tamamen boş geçmek yerine en azından yorumlanabilir grafik/harita/temel bilgi sorularını mutlaka topla.',
  },
  {
    mesajId: 95,
    kategori: 'sinav_strateji',
    baslik: 'Optik forma kodlamayı soru soru mu, sayfa sayfa mı yapmalıyım?',
    cevapMetni:
      'Kodlamayı tüm sınavın en sonuna bırakmak süre bittiğinde panikle kaydırma yapmaya veya yetiştirememeye yol açar; soru soru kodlamak ise dikkati bölebilir.\n\n• En güvenli ve dengeli yöntem "sayfa bitiminde kodlama" veya "her 5 soruda bir kodlama"dır.\n• Sayfa bitiminde optiğe geçerken geçirdiğin o 10 saniye aynı zamanda gözün ve beynin için mini bir nefes molası görevi görür.\n• Kodlama yaparken her 5 soruda bir soru numarası ile optik numarasını mutlaka eşleştir; kaydırma riskini sıfıra indirir.',
  },
  {
    mesajId: 96,
    kategori: 'sinav_strateji',
    baslik: 'Zorlandığım bir soruda en fazla kaç dakika ısrar etmeliyim?',
    cevapMetni:
      'Bir soruya "bunu mutlaka çözmeliyim" diyerek 5 dakika harcamak yalnızca tek soruya değil, onun yüzünden sürenin yetmeyeceği sonraki 4 kolay soruya mal olur.\n\n• Bir soruyu okuduğunda ilk 60–90 saniye içinde çözüm yolu veya ilk adım görünmüyorsa hemen yanına işaret koyup geç.\n• İşlem başlattın ama ortasında tıkandıysan en fazla 2 dakika sınırını koy; açılmıyorsa karalamayı temiz bırakıp turlama sonrası dön.\n• Çoğu zaman başka sorulara geçip 20 dakika sonra geri döndüğünde zihnin o sorudaki kör noktayı 15 saniyede görür.',
  },
  {
    mesajId: 97,
    kategori: 'sinav_strateji',
    baslik: 'Çıkmış sınav soruları (ÖSYM / MEB) ne zaman ve nasıl çözülmeli?',
    cevapMetni:
      'Çıkmış sınav soruları piyasada çözebileceğin hiçbir denemeyle kıyaslanamayacak kadar değerli "gerçek sınav dili" kılavuzudur; çok erken harcanmamalı ama sona da sıkıştırılmamalıdır.\n\n• Konu ilerledikçe son 5–7 yıl dışındaki eski çıkmış soruları konu testi gibi çözüp tarzı tanıyabilirsin.\n• Son 4–5 yılın gerçek sınav kitapçıklarını ise sınava son 1–1,5 ay kala gerçek sınav saatinde ve optik kullanarak tam deneme şeklinde uygula.\n• Gerçek sınavlarda tuzak cümlelerin nasıl kurulduğunu görmek gereksiz zor ve mantıksız piyasa sorularından etkilenmeni önler.',
  },
  {
    mesajId: 98,
    kategori: 'sinav_strateji',
    baslik: 'MEB ders kitaplarını ve OGM Materyal sorularını çözmek gerçekten gerekli mi?',
    cevapMetni:
      'Sınav sorularını hazırlayan komisyonların temel müfredat ve kazanım sınırı doğrudan MEB ders kitaplarıdır; özellikle Biyoloji, Kimya, Tarih, Coğrafya ve Felsefe’de birebir benzerlikler çok yüksektir.\n\n• Özellikle Fen ve Sosyal derslerinde okul kitaplarındaki "Okuma Parçası", "Etkinlik" ve "Ünite Sonu Değerlendirme" sorularını mutlaka tara.\n• OGM Materyal ve MEB Kazanım testleri hem erişilebilir hem de müfredat dışı detaya sapmadan net çizgiyi gösterir.\n• Piyasa kaynaklarında görüp paniklediğin aşırı uç bilgilerin hangisinin sınav kapsamı içinde olduğunu MEB kitabından kontrol edebilirsin.',
  },
  {
    mesajId: 99,
    kategori: 'sinav_strateji',
    baslik: 'Sınav sabahı kahvaltı, su tüketimi ve son dakika tekrarları nasıl olmalı?',
    cevapMetni:
      'Sınav sabahı vücuda ve beyne alışık olmadığı hiçbir şok yaşatmamalısın; o sabah olağanüstü bir gün değil, haftalardır yaptığın bir denemenin aynısı gibi geçmelidir.\n\n• Daha önce hiç yemediğin ağır, yağlı veya aşırı şekerli bir kahvaltı yerine her zaman yediğin dengeli (yumurta, peynir, tam tahıl gibi) hafif kahvaltıyı yap.\n• Sınavdan hemen önce aşırı su içmek ilk saat içinde tuvalet ihtiyacıyla dikkatini dağıtabilir; suyu yudum yudum ve dengeli iç.\n• Sınav kapısı önünde kesinlikle yeni formül bakma veya arkadaşlarla "şu çıktı mı" sohbetine girme; sakin nefesle salona geç.',
  },
  {
    mesajId: 100,
    kategori: 'sinav_strateji',
    baslik: 'Son 1 ayda yeni konu çalışmaya devam etmeli miyim yoksa sadece deneme mi çözmeliyim?',
    cevapMetni:
      'Son 1 ayda her şeyi bırakıp yalnızca deneme çözmek bazı kolay netli eksikleri kaçırmana yol açar; öte yandan denemeyi azaltıp ağır sıfır konulara gömülmek de sınav hızını düşürür.\n\n• En ideal dağılım: vaktinin %70’i genel/branş denemeleri ve deneme analizine, %30’u ise denemelerden çıkan kısa tekrarlara ve yüksek getirili konulara ayrılmalıdır.\n• Sınavda her yıl kesin çıkan ama henüz bakmadığın kısa/orta konular varsa (ör. bazı Fen/Sosyal veya temel Matematik başlıkları) son 2–3 haftaya kadar temizleyebilirsin.\n• Son 10 güne girildiğinde ise yeni ve çok zor bir konuya sıfırdan başlamak yerine bildiğin alanlardaki hata payını sıfırlamaya odaklan.',
  },
];

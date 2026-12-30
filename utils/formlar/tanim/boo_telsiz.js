'use strict';
const { m, satir } = require('../dsl');
module.exports = require('./_talimat')({
  kod: "boo_telsiz", baslik: "Telsiz Kullanım Talimatı", giris: "Harekât üssünde ilan edilen ve çıktısı alınarak asılan talimattır.",
  
  maddeler: [
  "Telsiz kapalı konumundayken anten ve batarya takılacak yerlerine oturduğuna emin olunduktan sonra açılacaktır. Telsiz anteninden tutularak taşınmayacaktır. Telsizlerin şarjları kontrol edilecektir.",
  "Telsiz kullanımı esnasında antenin vücuda temas etmemesine dikkat edilecek, özelikle gönderme sırasında yüzünüze 2.5- 5 cm uzakta olmasına özen gösterilecektir.",
  "Telsizle sadece hizmete yönelik konuşmalar yapılacaktır. Özel konuşma yapılmayacak, yapılmasına müsaade edilmeyecektir.",
  "Telsizle yapılan konuşmaların kısa, öz ve anlaşılır olmasına dikkat edilecektir.",
  "Telsizler konuşma yaparken, mandala basarak konuşmaya girilmeyecek, mevcut konuşmanın bitmesi beklenecektir.",
  "Telsizle yapılacak konuşmalar orta ses tonuyla ve tek tek konuşularak yapılacaktır.",
  "Telsiz cihazları patlayıcı ve parlayıcı maddelerin bulunduğu yerlerde kullanılmayacaktır.",
  "Aramayı yapan önce aradığı istasyonun kodunu sonra kendi kodunu belirtecek ve tamam diyerek konuşmayı bitirecektir.",
  "Aranan istasyon bu çağrıyı aldığında; önce kendi kodunu sonra arayanın kodunu söyleyerek dinlemede olduğunu bildirecektir.",
  "Arayan istasyon konuşmasını yaptıktan sonra \"tamam\" diyerek bitirecek, konuşmayı dinleyen konuşma sonunda \"anlaşıldı tamam\" diyerek konuşmayı bitirecektir. Bu şekilde haberleşme tamamlanmış olacak, konuşma tam anlaşılmamış ise, anlaşılmadığı ve tekrarlanması aynı şekilde istenecektir.",
  "Telsizle yapılan haberleşme sırasında konuşulan kişinin yetkili kişi olup olmadığı konusunda tereddüde düşüldüğünde, sorulacak bazı sorularla kendisini tam olarak tanıtması istenecektir.",
  "Telsizlerin yetkisiz kişilerin eline geçmesine ve bu kişiler tarafından kullanılmasına engel olunması için kullanılmayan telsizler kilitli yerlerde emniyet altına alınacaktır."
],
});

'use strict';
const { m, satir } = require('../dsl');
module.exports = require('./_talimat')({
  kod: "boo_kamp", baslik: "Kamp Alanı Güvenlik ve Emniyet Planı", giris: "Harekât üssünde ilan edilen ve çıktısı alınarak asılan talimattır.",
  ust: [satir(m('kamp_alani', 'Kamp alanı büyüklüğü (m²)', 1, { giris: 'sayi' }))],
  maddeler: [
  "Kamp alanı, yukarıda belirtilen büyüklükte güvenlik şeridi ile çevrelenecektir.",
  "Kamp alanı güvenliği için nöbet çizelgesi yapılacaktır.",
  "Kamp alanı içerisinde sigara içme alanı belirlenecek ve burası haricinde sigara içilmeyecektir.",
  "Kamp alanında gece için projektör kurulacak ve hava karardığında aktif hale getirilecektir.",
  "Kamp alanına giriş ve çıkışlar nöbetçi personel vasıtasıyla kayıt altına alınacaktır.",
  "Kamp alanı içerisinde tüm çadırların yanında, jeneratörlerin yanında ve sigara alanında YSC bulundurulacak ve ihtiyaç halinde kullanılacaktır.",
  "Kamp alanı içerisinde kullanılan jeneratörler için benzin kullanımında azami dikkat edilecek açık alanda benzin bulundurulmayacak ve kapalı alanda muhafaza edilecektir.",
  "Kamp alanı güvenlik personeli aynı zamanda kamp alanında yangın gözcüsüdür."
],
});

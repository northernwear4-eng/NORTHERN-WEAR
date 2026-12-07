/** Demo photography (Unsplash licence). Swap for your own shoots via the admin later. */
const u = (id) => `https://images.unsplash.com/${id}`;

export const photos = {
  heroRobe: u('photo-1788035962791-b12a5b5c59dd'), // green agbada, carved staff
  heroTryOn: u('photo-1795437723899-51a1c892ef1d'), // tan agbada on a street
  bespoke: u('photo-1788292963879-9ab3f32a19b6'), // tailor at machine
  measure: u('photo-1771587756631-6cffb69fc434'), // drawing on a pattern
  cutting: u('photo-1788009732092-59a1eea5daa1'), // scissors, tape, cloth
  workshop: u('photo-1744808336885-c6b2425c3f1e'), // man sewing at station
  cuttingTable: u('photo-1764298493231-59ae059cdc7e'), // woman cutting fabric
  womenswear: u('photo-1787779350771-a4253704dcad'), // blue satin kaftan
  couple: u('photo-1788035963488-cbfabe82ed4a'), // olive wedding attire
  academy: u('photo-1746395592054-dc3aed101f72'), // class at machines
  academyDetail: u('photo-1788033955883-e7e938162658'), // embroidering under lamp
  careers: u('photo-1790943780822-9918073fe9f1'), // two women sewing
  fabrics: u('photo-1771098206750-6be5aef4f503'), // fabric rolls
  threads: u('photo-1517146783983-418c681b56c5'), // thread spools
  auth: u('photo-1780504863007-44f229d4d33f'), // tailor at vintage machine
  categories: {
    kaftan: u('photo-1776880470432-141435e80e0b'),
    babban_riga: u('photo-1782566208081-6b5135fddf23'),
    senator: u('photo-1763823132521-72f373850de2'),
    suit: u('photo-1620511450270-47162b983078'),
    abaya: u('photo-1787779350771-a4253704dcad'),
    bridal: u('photo-1786529744126-c15f03a46300'),
    gown: u('photo-1687052093309-7a14efa58ecb'),
    caps: u('photo-1688143029511-b37423aa60a2'),
  },
  gallery: [
    u('photo-1795437723898-73c9086812d7'),
    u('photo-1776880471207-d183341477fd'),
    u('photo-1788035962539-a1d6ef60ec48'),
    u('photo-1763823183722-bba1c4f14c4f'),
    u('photo-1766107349403-673a73ad5cb3'),
    u('photo-1630494692744-815ca085732d'),
  ],
};

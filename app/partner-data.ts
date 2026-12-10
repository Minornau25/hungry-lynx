import upnatomLogo from "../images/logos-convenios/upnatom.png";
import ammucentralLogo from "../images/logos-convenios/ammucentral.png";
import bennysLogo from "../images/logos-convenios/bennys.png";
import growshopLogo from "../images/logos-convenios/growshop.png";
import lscustomLogo from "../images/logos-convenios/lscustom.png";
import mecasandyLogo from "../images/logos-convenios/mecasandy.png";
import taxiLogo from "../images/logos-convenios/taxi.png";
import yellowjackLogo from "../images/logos-convenios/yellowjack.png";
import pawnshopLogo from "../images/logos-convenios/pawnshop.png";
import irishLogo from "../images/logos-convenios/irish.png";
import bufetLogo from "../images/logos-convenios/bufete.png";
import vanillaLogo from "../images/logos-convenios/vanilla.png";
import samsLogo from "../images/logos-convenios/sams.png";
import sapdLogo from "../images/logos-convenios/sapd.png";

type Partner = {
  id: string;
  name: string;
  validFrom: string;
  initials: string;
  image: typeof upnatomLogo;
  active: boolean;
  benefit?: string;
};

const partners: Partner[] = [
  {
    id: "upnatom",
    name: "Up-N-Atom",
    validFrom: "28/11/2026",
    initials: "01",
    image: upnatomLogo,
    active: true,
  },
  {
    id: "ammucentral",
    name: "Ammu-nation Central",
    validFrom: "28/11/2026",
    initials: "02",
    image: ammucentralLogo,
    active: true,
  },
  {
    id: "bennys",
    name: "Benny's Original Motor Works",
    validFrom: "29/11/2026",
    initials: "03",
    image: bennysLogo,
    active: true,
  },
  {
    id: "bufet",
    name: "Buffet de Abogados Fernández",
    validFrom: "29/11/2026",
    initials: "04",
    image: bufetLogo,
    active: true,
  },
  {
    id: "vanilla",
    name: "Vanilla Unicorn",
    validFrom: "29/11/2026",
    initials: "05",
    image: vanillaLogo,
    active: true,
  },
  {
    id: "lscustom",
    name: "Los Santos Customs",
    validFrom: "30/11/2026",
    initials: "06",
    image: lscustomLogo,
    active: true,
  },
  {
    id: "irish",
    name: "Irish Pub",
    validFrom: "30/11/2026",
    initials: "07",
    image: irishLogo,
    active: true,
  },
  {
    id: "mecasandy",
    name: "Mecánico Sandy",
    validFrom: "02/12/2026",
    initials: "08",
    image: mecasandyLogo,
    active: true,
  },
  {
    id: "taxi",
    name: "Downtown Cab Co.",
    validFrom: "02/12/2026",
    initials: "09",
    image: taxiLogo,
    active: true,
  },
  {
    id: "yellowjack",
    name: "Yellow Jack Inn",
    validFrom: "03/12/2026",
    initials: "10",
    image: yellowjackLogo,
    active: true,
  },
  {
    id: "pawnshop",
    name: "Pawn Shop Mahoe",
    validFrom: "05/12/2026",
    initials: "11",
    image: pawnshopLogo,
    active: true,
  },
  {
    id: "growshop",
    name: "Green District",
    validFrom: "06/12/2026",
    initials: "12",
    image: growshopLogo,
    active: true,
  },
  {
    id: "sams",
    name: "SAMS",
    validFrom: "09/12/2026",
    initials: "13",
    image: samsLogo,
    active: true,
  },
  {
    id: "sapd",
    name: "SAPD",
    validFrom: "09/12/2026",
    initials: "14",
    image: sapdLogo,
    active: true,
  },
];

export default partners;

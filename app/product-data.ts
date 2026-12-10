import cafeConLecheImage from "../images/products/cafe-con-leche-lynx.png";
import churrosImage from "../images/products/churros-lynx.png";
import energyImage from "../images/products/energy-lynx.png";
import jamonImage from "../images/products/jamon-lynx.png";
import lecheMerengadaImage from "../images/products/leche-merengada-lynx.png";
import lynxNoelImage from "../images/products/lynx-noel.png";
import lynxImage from "../images/products/lynx.png";
import midnightRacoonImage from "../images/products/midnight-racoon.png";
import neonPandaImage from "../images/products/neon-panda.png";
import snackMonsterImage from "../images/products/snack-monster.png";
import tortillaImage from "../images/products/tortilla-lynx.png";
import billeteraImage from "../images/products/billetera.png";
import bolsapapelImage from "../images/products/bolsa-de-papel.png";
import botevacioImage from "../images/products/bote-vacio.png";
import rascayganaImage from "../images/products/rasca-y-gana-lynx.png";
import aguaImage from "../images/products/agua.png";

const products = [
  {
    id: "tortilla-lynx",
    category: "Comida",
    name: "Bocadillo Tortilla de Patata",
    description: "Bocadillo de tortilla de patata con pan recién horneado.",
    price: "$60.00",
    icon: "🥪",
    image: tortillaImage,
    rarity: null,
  },
  {
    id: "jamon-lynx",
    category: "Comida",
    name: "Bocadillo Jamón Serrano",
    description: "Bocadillo de jamón ibérico de bellota con pan recién horneado.",
    price: "$60.00",
    icon: "🥪",
    image: jamonImage,
    rarity: null,
  },
  {
    id: "churros-lynx",
    category: "Comida",
    name: "Churros con Chocolate",
    description: "Churros recién hechos con chocolate caliente.",
    price: "$60.00",
    icon: "🍩",
    image: churrosImage,
    rarity: null,
  },
  {
    id: "leche-merengada-lynx",
    category: "Bebida",
    name: "Leche Merengada",
    description: "Leche caliente con merengue y un toque de vainilla.",
    price: "$40.00",
    icon: "🍹",
    image: lecheMerengadaImage,
    rarity: null,
  },
  {
    id: "cafe-con-leche-lynx",
    category: "Bebida",
    name: "Café con Leche",
    description: "Café caliente con leche y un toque de vainilla.",
    price: "$40.00",
    icon: "☕",
    image: cafeConLecheImage,
    rarity: null,
  },
  {
    id: "energy-lynx",
    category: "Bebida",
    name: "Energy Lynx",
    description: "Bebida energética con sabor a frutas tropicales.",
    price: "$40.00",
    icon: "🥤",
    image: energyImage,
    rarity: null,
  },
    {
    id: "neon-panda",
    category: "Coleccionables",
    name: "Neon Panda",
    description: "Figura de acción poco común con diseño original de la marca.",
    price: "$300.00",
    icon: "🧸",
    image: neonPandaImage,
    rarity: { label: "Poco común", color: "uncommon" },
  },
  {
    id: "midnight-racoon",
    category: "Coleccionables",
    name: "Midnight Racoon",
    description: "Figura de acción rara con diseño original de la marca.",
    price: "$600.00",
    icon: "🧸",
    image: midnightRacoonImage,
    rarity: { label: "Raro", color: "rare" },
  },
  {
    id: "snack-monster",
    category: "Coleccionables",
    name: "Snack Monster",
    description: "Figura de acción épica con diseño original de la marca.",
    price: "$1200.00",
    icon: "🧸",
    image: snackMonsterImage,
    rarity: { label: "Épico", color: "epic" },
  },  
  {
    id: "lynx",
    category: "Coleccionables",
    name: "Lynx",
    description: "Figura de acción legendaria con diseño original de la marca.",
    price: "$2400.00",
    icon: "🧸",
    image: lynxImage,
    rarity: { label: "Legendario", color: "legendary" },
  },
  {
    id: "lynx-noel",
    category: "Coleccionables",
    name: "Lynx Noel",
    description: "Figura de acción legendaria con diseño navideña. Promocional de temporada.",
    price: "$100.00",
    icon: "🧸",
    image: lynxNoelImage,
    rarity: { label: "Legendario", color: "legendary" },
  },
  {
    id: "rasca-y-gana-lynx",
    category: "Otros",
    name: "Rasca y Gana",
    description: "Juego de azar con premios sorpresa.",
    price: "$100.00",
    icon: "🎟️",
    image: rascayganaImage,
    rarity: null,
  },
  {
    id: "billetera",
    category: "Otros",
    name: "Billetera",
    description: "Billetera con diseño original de la marca.",
    price: "$300.00",
    icon: "👛",
    image: billeteraImage,
    rarity: null,
  },
  {
    id: "bolsa-de-papel",
    category: "Otros",
    name: "Bolsa de Papel",
    description: "Bolsa de papel con diseño original de la marca.",
    price: "$200.00",
    icon: "🛍️",
    image: bolsapapelImage,
    rarity: null,
  },
  {
    id: "bote-vacio",
    category: "Otros",
    name: "Bote Vacío",
    description: "Bote vacío para almacenar productos.",
    price: "$4.00",
    icon: "🗑️",
    image: botevacioImage,
    rarity: null,
  },
  {
    id: "agua",
    category: "Bebida",
    name: "Agua",
    description: "Agua mineral natural. Máximo 20 unidades por cliente.",
    price: "$50.00",
    icon: "💧",
    image: aguaImage,
    rarity: null,
  },
];

export default products;

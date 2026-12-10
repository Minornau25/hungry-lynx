import combo3x3Image from "../images/combos/3x3.png";
import combo5x5Image from "../images/combos/5x5.png";
import combo6x6Image from "../images/combos/6x6.png";
import combo10x10Image from "../images/combos/10x10.png";

const combos = [
  {
    id: "combo-3x3",
    name: "Combo 3x3",
    description: "3 Comidas y 3 Bebidas a elegir del catálogo. Consultar condiciones.",
    price: "$270.00",
    icon: "🍔",
    image: combo3x3Image,
  },
  {
    id: "combo-5x5",
    name: "Combo 5x5",
    description: "5 Comidas y 5 Bebidas a elegir del catálogo. Disponible solo para servicios de emergencia.",
    price: "$450.00",
    icon: "🍔",
    image: combo5x5Image,
  },
  {
    id: "combo-6x6",
    name: "Combo 6x6",
    description: "6 Comidas y 6 Bebidas a elegir del catálogo. Consultar condiciones.",
    price: "$540.00",
    icon: "🍔",
    image: combo6x6Image,
  },
  {
    id: "combo-10x10",
    name: "Combo 10x10",
    description: "10 Comidas y 10 Bebidas a elegir del catálogo. Disponible solo para servicios de emergencia.",
    price: "$900.00",
    icon: "🍕",
    image: combo10x10Image,
  },
];

export default combos;

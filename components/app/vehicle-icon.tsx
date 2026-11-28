import { Bike, Bus, Car, CarFront, Tractor, Truck, type LucideProps } from "lucide-react";

/** Ícone de linha conforme o tipo de veículo. */
export function VehicleIcon({ category, ...props }: { category?: string | null } & LucideProps) {
  const Icon =
    category === "truck" ? Truck : category === "bus" ? Bus : category === "motorcycle" ? Bike : category === "agricultural" ? Tractor : category === "pickup" ? CarFront : Car;
  return <Icon {...props} />;
}

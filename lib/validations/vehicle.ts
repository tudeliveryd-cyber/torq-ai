import { z } from "zod";
import { fuelTypes, vehicleCategories } from "@/lib/supabase/types";

const maxYear = () => new Date().getFullYear() + 1;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();

export const vehicleSchema = z.object({
  category: z.enum(vehicleCategories as [string, ...string[]]).catch("car"),
  make: z.string().trim().min(1).max(40),
  model: z.string().trim().min(1).max(60),
  year: z.coerce.number().int().min(1950).refine((y) => y <= maxYear()),
  engine: optionalText(40),
  fuel: z.enum(fuelTypes as [string, ...string[]]),
  mileage: z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[.\s,]/g, "") : v),
    z.coerce.number().int().min(0).max(3_000_000),
  ),
  plate: z
    .string()
    .trim()
    .toUpperCase()
    .max(12)
    .refine((v) => v === "" || /^[A-Z0-9][A-Z0-9 -]{1,11}$/.test(v))
    .transform((v) => (v === "" ? null : v.replace(/\s+/g, " ")))
    .nullable(),
});

export type VehicleInput = z.infer<typeof vehicleSchema>;
export type VehicleField = keyof VehicleInput;

/** Marcas mais comuns no Brasil e no Paraguai, usadas como sugestão no campo Marca. */
export const commonMakes = [
  "Audi", "BMW", "BYD", "Chery", "Chevrolet", "Citroën", "Fiat", "Ford", "GWM", "Honda", "Hyundai",
  "Isuzu", "JAC", "Jeep", "Kia", "Land Rover", "Mazda", "Mercedes-Benz", "Mitsubishi", "Nissan",
  "Peugeot", "Ram", "Renault", "Suzuki", "Toyota", "Volkswagen", "Volvo",
  // Pesados, motos e máquinas
  "Agrale", "Case IH", "DAF", "Foton", "Iveco", "John Deere", "Marcopolo", "Massey Ferguson", "New Holland",
  "Scania", "Shacman", "Sinotruk", "Valtra", "Volkswagen Caminhões", "Volvo Trucks", "Yamaha", "Kawasaki", "Bajaj",
];

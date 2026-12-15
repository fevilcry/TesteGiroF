import { Bike, Car, Truck } from 'lucide-react';
import type { VehicleType } from '../types/app';

interface VehicleIconProps {
  vehicle: VehicleType;
  size?: number;
  className?: string;
}

export function VehicleIcon({ vehicle, size = 18, className }: VehicleIconProps) {
  if (vehicle === 'carro') {
    return <Car size={size} className={className} aria-hidden="true" />;
  }
  if (vehicle === 'bicicleta') {
    return <Bike size={size} className={className} aria-hidden="true" />;
  }
  if (vehicle === 'caminhao') {
    return <Truck size={size} className={className} aria-hidden="true" />;
  }
  // Crisp minimalist motorcycle outline icon for 'moto' (distinct from 'bicicleta')
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="5.5" cy="16.5" r="3" />
      <circle cx="18.5" cy="16.5" r="3" />
      <path d="M5.5 16.5h6.5l3-6h3.5" />
      <path d="M13 7h2.5l3 9.5" />
      <path d="M9 10.5h4.5l-2 4H7.5" />
    </svg>
  );
}

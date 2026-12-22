import { getBillableShippingWeight, isSinglePieceShipment } from '../src/utils/glycerineShipping';
import { calculateDeliveryFee } from '../src/utils/delivery';
import type { CartItem } from '../src/types';

function assertEqual(actual: number | boolean, expected: number | boolean, label: string): void {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, received ${actual}`);
  }
}

const eligibleSinglePiece = [{
  id: 'single', productId: 'pg-single', productTitle: 'Pressure Gauge 2.5 inch',
  productSlug: 'pressure-gauge', productImage: '', sku: 'PG-25', unitPrice: 11200,
  quantity: 1, subtotal: 11200, maxStock: 10, weightKg: 0.9,
  glycerineShippingEligible: true,
}] as CartItem[];

assertEqual(isSinglePieceShipment(eligibleSinglePiece), true, 'one cart line / one unit detection');
assertEqual(getBillableShippingWeight(eligibleSinglePiece, true, 'door_to_door'), 1, 'single piece with glycerine has 1kg minimum');
assertEqual(getBillableShippingWeight(eligibleSinglePiece, false, 'door_to_door'), 1, 'single piece without glycerine has 1kg minimum');
assertEqual(getBillableShippingWeight(eligibleSinglePiece, false, 'local_cargo'), 1, 'single piece local cargo has 1kg minimum');
assertEqual(calculateDeliveryFee(getBillableShippingWeight(eligibleSinglePiece, true, 'door_to_door'), 650), 650, 'single piece TCS/Leopard minimum charge is Rs.650');
assertEqual(calculateDeliveryFee(getBillableShippingWeight(eligibleSinglePiece, false, 'local_cargo'), 300), 300, 'single piece Local Cargo minimum charge is Rs.300');

const heavierSinglePiece = [{ ...eligibleSinglePiece[0], weightKg: 1.25 }] as CartItem[];
assertEqual(getBillableShippingWeight(heavierSinglePiece, false, 'door_to_door'), 1.25, 'single piece heavier than 1kg uses actual weight');
assertEqual(getBillableShippingWeight(eligibleSinglePiece, false, 'self_pickup'), 0.9, 'self pickup does not apply minimum billable courier weight');

const twoPieceSameLine = [{ ...eligibleSinglePiece[0], quantity: 2, weightKg: 0.9 }] as CartItem[];
assertEqual(isSinglePieceShipment(twoPieceSameLine), false, 'two units in one line are not a single-piece shipment');
assertEqual(getBillableShippingWeight(twoPieceSameLine, false, 'door_to_door'), 0.9, 'existing eligible multi-piece TCS concession remains 50%');

const invalidQuantity = [{ ...eligibleSinglePiece[0], quantity: 0 }] as CartItem[];
assertEqual(isSinglePieceShipment(invalidQuantity), false, 'zero quantity is not a single-piece shipment');

console.log('PASS: single-piece shipments bill at a 1.00 kg minimum (Rs.650 courier / Rs.300 local cargo) with or without glycerine.');
console.log('PASS: multi-piece eligible TCS glycerine concession remains unchanged.');

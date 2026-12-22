import { getBillableShippingWeight, isSinglePieceShipment } from '../src/utils/glycerineShipping';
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
assertEqual(getBillableShippingWeight(eligibleSinglePiece, true, 'door_to_door'), 0.9, 'single piece with glycerine uses full weight');
assertEqual(getBillableShippingWeight(eligibleSinglePiece, false, 'door_to_door'), 0.9, 'single piece without glycerine uses full weight');
assertEqual(getBillableShippingWeight(eligibleSinglePiece, false, 'local_cargo'), 0.9, 'single piece local cargo uses full weight');

const twoPieceSameLine = [{ ...eligibleSinglePiece[0], quantity: 2, weightKg: 0.9 }] as CartItem[];
assertEqual(isSinglePieceShipment(twoPieceSameLine), false, 'two units in one line are not a single-piece shipment');
assertEqual(getBillableShippingWeight(twoPieceSameLine, false, 'door_to_door'), 0.9, 'existing eligible multi-piece TCS concession remains 50%');

const invalidQuantity = [{ ...eligibleSinglePiece[0], quantity: 0 }] as CartItem[];
assertEqual(isSinglePieceShipment(invalidQuantity), false, 'zero quantity is not a single-piece shipment');

console.log('PASS: single-piece shipping charges full actual parcel weight with or without glycerine.');
console.log('PASS: multi-piece eligible TCS glycerine concession remains unchanged.');

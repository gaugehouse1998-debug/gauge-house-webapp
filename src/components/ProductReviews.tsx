import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Star } from 'lucide-react';
import { db } from '../lib/firebase';
interface Review { id: string; rating: number; review: string; customerName?: string; }
export const ProductReviews: React.FC<{ productId: string }> = ({ productId }) => {
  const [reviews, setReviews] = useState<Review[]>([]);
  useEffect(() => {
    if (!productId) return;
    return onSnapshot(query(collection(db, 'product_reviews'), where('productId', '==', productId), where('status', '==', 'approved')), (snap) => {
      setReviews(snap.docs.map((item) => ({ id: item.id, ...item.data() } as Review)));
    }, (error) => console.warn('Approved product reviews could not load:', error));
  }, [productId]);
  if (!reviews.length) return null;
  return <section className="mb-12 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
    <h2 className="mb-4 text-xl font-extrabold text-neutral-900">Verified Buyer Reviews</h2>
    <div className="grid gap-3 sm:grid-cols-2">{reviews.map((item) => <article key={item.id} className="rounded-xl border border-neutral-100 bg-neutral-50 p-4">
      <div className="flex items-center gap-1 text-amber-500" aria-label={String(item.rating) + ' out of 5 stars'}>{Array.from({ length: 5 }, (_, index) => <Star key={index} className="h-4 w-4" fill={index < Number(item.rating || 0) ? 'currentColor' : 'none'} />)}</div>
      <p className="mt-2 text-sm leading-relaxed text-neutral-700">{item.review}</p>
      <p className="mt-3 text-[11px] font-bold text-neutral-500">{item.customerName || 'Verified customer'} · Verified purchase</p>
    </article>)}</div>
  </section>;
};
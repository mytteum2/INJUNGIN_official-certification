'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { won } from '@/lib/format';
import { WishlistButton } from '@/components/wishlist-button';

export interface PurchaseOption {
  id: string;
  sku: string;
  label: string;
  price: number;
  stock: number;
}

interface ProductPurchaseBoxProps {
  productId: string;
  productName: string;
  options: PurchaseOption[];
  initialSaved: boolean;
  isLoggedIn: boolean;
}

export function ProductPurchaseBox({
  productId,
  productName,
  options,
  initialSaved,
  isLoggedIn,
}: ProductPurchaseBoxProps) {
  const router = useRouter();
  const [selectedOptionId, setSelectedOptionId] = useState<string>(options[0]?.id ?? '');
  const [quantity, setQuantity] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [cartSuccess, setCartSuccess] = useState(false);

  const selectedOption = options.find((opt) => opt.id === selectedOptionId) ?? options[0];
  const maxStock = selectedOption ? selectedOption.stock : 0;
  const isAvailable = options.length > 0 && maxStock > 0;
  const unitPrice = selectedOption ? selectedOption.price : 0;
  const totalPrice = unitPrice * quantity;

  function handleQuantityChange(delta: number) {
    setQuantity((prev) => {
      const next = prev + delta;
      if (next < 1) return 1;
      if (maxStock > 0 && next > maxStock) return maxStock;
      return next;
    });
  }

  async function handleAddToCart(isDirectBuy = false) {
    if (!isAvailable || !selectedOption) return;
    if (!isLoggedIn) {
      router.push(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setBusy(true);
    setMessage('');
    setCartSuccess(false);

    try {
      const response = await fetch('/api/shop/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variantId: selectedOption.id, quantity }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || '장바구니 담기에 실패했습니다.');
      }

      if (isDirectBuy) {
        router.push('/cart');
      } else {
        setCartSuccess(true);
        setMessage('장바구니에 상품을 담았습니다.');
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : '처리 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="samda-purchase-box">
      {/* Product Spec Table (Samdamall Style) */}
      <table className="samda-spec-table" aria-label="기본 상품 정보">
        <tbody>
          <tr>
            <th>판매가</th>
            <td>
              <strong className="samda-price-highlight">
                {isAvailable ? won(unitPrice) : '판매 준비 중'}
              </strong>
            </td>
          </tr>
          <tr>
            <th>국내·해외배송</th>
            <td>국내배송 (제주 산지직송)</td>
          </tr>
          <tr>
            <th>배송방법</th>
            <td>택배 배송 (우체국택배 / CJ대한통운)</td>
          </tr>
          <tr>
            <th>배송비</th>
            <td>
              <span>3,500원</span>
              <span className="samda-free-shipping-tag">50,000원 이상 무료배송</span>
            </td>
          </tr>
          <tr>
            <th>원산지</th>
            <td>대한민국 제주특별자치도</td>
          </tr>
          <tr>
            <th>제조/판매원</th>
            <td>헤이피피 (차윤미)</td>
          </tr>
        </tbody>
      </table>

      {isAvailable ? (
        <>
          {/* Option Selection */}
          <div className="samda-option-section">
            <label htmlFor="product-option-select" className="samda-option-label">
              상품 옵션선택
            </label>
            <select
              id="product-option-select"
              className="samda-option-select"
              value={selectedOptionId}
              onChange={(e) => {
                setSelectedOptionId(e.target.value);
                setQuantity(1);
                setMessage('');
                setCartSuccess(false);
              }}
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} · {won(opt.price)} (남은재고: {opt.stock}개)
                </option>
              ))}
            </select>
          </div>

          {/* Selected Option Card */}
          {selectedOption && (
            <div className="samda-selected-card">
              <div className="samda-selected-info">
                <strong>{productName}</strong>
                <span className="samda-selected-label">{selectedOption.label}</span>
              </div>
              <div className="samda-selected-actions">
                <div className="samda-qty-picker" aria-label="수량 조절">
                  <button
                    type="button"
                    onClick={() => handleQuantityChange(-1)}
                    disabled={quantity <= 1 || busy}
                    aria-label="수량 감소"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    readOnly
                    value={quantity}
                    aria-label="선택 수량"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuantityChange(1)}
                    disabled={quantity >= maxStock || busy}
                    aria-label="수량 증가"
                  >
                    +
                  </button>
                </div>
                <div className="samda-selected-price">{won(totalPrice)}</div>
              </div>
            </div>
          )}

          {/* Total Price Section */}
          <div className="samda-total-row">
            <span className="samda-total-label">총 상품금액</span>
            <div className="samda-total-value">
              <strong>{won(totalPrice)}</strong>
              <span className="samda-total-qty">({quantity}개)</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="samda-btn-group">
            <button
              type="button"
              className="samda-cart-btn"
              disabled={busy}
              onClick={() => handleAddToCart(false)}
            >
              {busy ? '담는 중…' : '장바구니'}
            </button>
            <button
              type="button"
              className="samda-buy-btn"
              disabled={busy}
              onClick={() => handleAddToCart(true)}
            >
              바로구매
            </button>
          </div>

          <div className="samda-sub-actions">
            <WishlistButton productId={productId} initialSaved={initialSaved} />
          </div>

          {/* Feedback messages */}
          {message && (
            <div className={`samda-cart-toast ${cartSuccess ? 'success' : 'error'}`} role="status">
              <span>{message}</span>
              {cartSuccess && (
                <button
                  type="button"
                  className="samda-toast-link"
                  onClick={() => router.push('/cart')}
                >
                  장바구니 확인하기 →
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="samda-soldout-box">
          <p className="samda-soldout-title">품절 및 판매 준비 중인 상품입니다.</p>
          <p className="samda-soldout-sub">재입고 시 알림 및 판매가 재개될 예정입니다.</p>
          <div className="samda-sub-actions">
            <WishlistButton productId={productId} initialSaved={initialSaved} />
          </div>
        </div>
      )}

      {/* Safety & Trust Strip */}
      <div className="samda-trust-bullets">
        <div>🔒 토스페이먼츠 안전 결제 에스크로 시스템</div>
        <div>🌿 제주 청정 농가 100% 당일 산지 직송 원칙</div>
        <div>📦 파손 걱정 없는 3중 안심 에어캡 완충 포장</div>
      </div>
    </div>
  );
}

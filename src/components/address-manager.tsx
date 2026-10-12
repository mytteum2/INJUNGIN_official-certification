"use client";
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Address = {
  id: string;
  recipient: string;
  phone: string;
  postalCode: string;
  address: string;
  deliveryRequest: string;
  isDefault: boolean;
};

type PostcodeData = {
  zonecode: string;
  roadAddress: string;
  jibunAddress: string;
};

declare global {
  interface Window {
    daum?: {
      Postcode: new (options: { oncomplete: (data: PostcodeData) => void }) => { embed: (target: HTMLElement) => void };
    };
  }
}

const deliveryRequests = ['문 앞에 놓아주세요', '경비실에 맡겨주세요', '배송 전 연락 바랍니다', '직접 입력'];

export function AddressManager({ addresses }: { addresses: Address[] }) {
  const router = useRouter();
  const [formOpen, setFormOpen] = useState(false);
  const [postcodeReady, setPostcodeReady] = useState(false);
  const [postcodeOpen, setPostcodeOpen] = useState(false);
  const postcodeContainer = useRef<HTMLDivElement>(null);
  const [recipient, setRecipient] = useState('');
  const [phone, setPhone] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [baseAddress, setBaseAddress] = useState('');
  const [detailAddress, setDetailAddress] = useState('');
  const [deliveryRequest, setDeliveryRequest] = useState('');
  const [customRequest, setCustomRequest] = useState('');
  const [isDefault, setIsDefault] = useState(addresses.length === 0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!postcodeOpen || !postcodeReady || !postcodeContainer.current || !window.daum) return;
    new window.daum.Postcode({
      oncomplete: data => {
        setPostalCode(data.zonecode);
        setBaseAddress(data.roadAddress || data.jibunAddress);
        setDetailAddress('');
        setPostcodeOpen(false);
        setMessage('');
      },
    }).embed(postcodeContainer.current);
  }, [postcodeOpen, postcodeReady]);

  function findPostcode() {
    if (!postcodeReady || !window.daum) {
      setMessage('주소 검색 서비스를 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    setPostcodeOpen(true);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/shop/address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient,
          phone: phone.trim().replace(/[ ()]/g, ''),
          postalCode,
          address: `${baseAddress} ${detailAddress}`.trim(),
          deliveryRequest: deliveryRequest === '직접 입력' ? customRequest : deliveryRequest,
          isDefault,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? '배송지를 저장하지 못했습니다.');
      setRecipient('');
      setPhone('');
      setPostalCode('');
      setBaseAddress('');
      setDetailAddress('');
      setDeliveryRequest('');
      setCustomRequest('');
      setIsDefault(false);
      setFormOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '배송지를 저장하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function mutate(action: 'address-default' | 'address-delete', id: string) {
    setMessage('');
    try {
      const response = await fetch(`/api/shop/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? '요청을 처리하지 못했습니다.');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '요청을 처리하지 못했습니다.');
    }
  }

  return <section className="address-book">
    <Script
      src="https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js"
      strategy="lazyOnload"
      onReady={() => setPostcodeReady(true)}
      onError={() => setMessage('주소 검색 서비스를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')}
    />
    <div className="address-book-heading">
      <div><h2>저장된 배송지</h2><p className="muted">배송지를 저장하고 주문할 때 선택할 수 있습니다.</p></div>
      <button type="button" onClick={() => { setFormOpen(open => !open); setMessage(''); }}>{formOpen ? '닫기' : '배송지 추가'}</button>
    </div>

    {message && <p className="notice" role="alert">{message}</p>}

    {addresses.length === 0 && !formOpen && <p className="panel">저장된 배송지가 없습니다. 배송지 추가 버튼을 눌러 등록해 주세요.</p>}
    {addresses.map(address => <article className="address-card" key={address.id}>
      <div className="address-card-title">
        <strong>{address.recipient}</strong>
        {address.isDefault && <span className="address-default-badge">기본 배송지</span>}
      </div>
      <p>{address.phone}</p>
      <p>({address.postalCode}) {address.address}</p>
      {address.deliveryRequest && <p className="muted">배송 요청사항: {address.deliveryRequest}</p>}
      <div className="address-card-actions">
        {!address.isDefault && <button type="button" className="button-secondary" onClick={() => mutate('address-default', address.id)}>기본 배송지로 선택</button>}
        <button type="button" className="button-secondary" onClick={() => mutate('address-delete', address.id)}>삭제</button>
      </div>
    </article>)}

    {formOpen && <form className="address-form" onSubmit={submit}>
      <h2>배송지 추가</h2>
      <label>받는 사람<input name="recipient" value={recipient} onChange={event => setRecipient(event.target.value)} autoComplete="name" maxLength={60} required /></label>
      <div className="address-postcode-row">
        <label>우편번호<input value={postalCode} placeholder="우편번호 찾기를 이용해 주세요" readOnly required /></label>
        <button type="button" className="button-secondary" onClick={findPostcode} disabled={!postcodeReady}>우편번호 찾기</button>
      </div>
      {postcodeOpen && <div className="address-postcode-embed"><div className="address-postcode-embed-heading"><strong>주소 검색</strong><button type="button" className="button-secondary" onClick={() => setPostcodeOpen(false)}>닫기</button></div><div ref={postcodeContainer} /></div>}
      <label>기본 주소<input value={baseAddress} placeholder="우편번호 찾기 후 자동 입력됩니다" readOnly required /></label>
      <label>상세 주소<input value={detailAddress} onChange={event => setDetailAddress(event.target.value)} autoComplete="address-line2" maxLength={200} placeholder="상세 주소를 입력해 주세요" required /></label>
      <label>휴대폰 번호<input value={phone} onChange={event => setPhone(event.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" maxLength={16} required /></label>
      <label>배송 요청사항
        <select value={deliveryRequest} onChange={event => setDeliveryRequest(event.target.value)}>
          <option value="">배송 요청사항을 선택해 주세요</option>
          {deliveryRequests.map(request => <option key={request} value={request}>{request}</option>)}
        </select>
      </label>
      {deliveryRequest === '직접 입력' && <label>요청사항 직접 입력<input value={customRequest} onChange={event => setCustomRequest(event.target.value)} maxLength={200} required /></label>}
      <label className="address-default-check"><input type="checkbox" checked={isDefault} onChange={event => setIsDefault(event.target.checked)} /> 기본 배송지로 선택</label>
      <button type="submit" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
      <p className="muted" role="status">{postcodeReady ? '도로명 또는 지번 주소를 검색해 주세요.' : '주소 검색 서비스를 불러오는 중입니다.'}</p>
    </form>}
  </section>;
}

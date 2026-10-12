"use client";
export default function ErrorPage({ reset }: {
    reset: () => void;
}) { return <><h1>잠시 연결을 확인해 주세요</h1><p>요청을 처리하지 못했습니다. 다시 시도하거나 고객센터에 문의해 주세요.</p><button onClick={reset}>다시 시도</button></>; }

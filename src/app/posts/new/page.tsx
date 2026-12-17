import PostForm from "@/components/PostForm";
import { requireContractor } from "@/lib/auth";
import { savePost } from "../../actions";

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  await requireContractor();
  const { e } = await searchParams;
  return (
    <>
      <h1>시공 기록 작성</h1>
      {e && <div className="err">{e}</div>}
      <PostForm
        action={savePost}
        init={{ title: "", apt_name: "", address: "", unit_info: "", pyeong: "", started_on: null, finished_on: null, portfolio_summary: "", schedule: [], works: [], as: [] }}
      />
    </>
  );
}

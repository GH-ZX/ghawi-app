import { Monogram } from "@/components/invite/monogram";

export default function InviteNotFound() {
  return (
    <div className="iv" data-theme="ivory">
      <main className="iv-missing">
        <Monogram />
        <h1>لم نجد هذه الدعوة</h1>
        <p>تأكّدوا من الرابط كما وصلكم، أو اطلبوه من جديد ممّن دعاكم.</p>
      </main>
    </div>
  );
}

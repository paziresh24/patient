/** The support site's «viewer-message-container»: a grey notice in the place of the message bar. */
export default function SupportComposeNotice({ message }) {
  return (
    <div className="m-2.5 rounded-lg border border-[#e0e0e0] bg-[#f5f5f5] p-5 text-center text-[14px] text-slate-700" role="status">
      <p className="m-0 text-[14px]">{message}</p>
    </div>
  );
}

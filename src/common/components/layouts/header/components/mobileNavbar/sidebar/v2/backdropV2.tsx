interface BackDropProps {
  action: () => void;
}
export const BackDropV2 = ({ action }: BackDropProps) => {
  return <div data-hide-bottom-nav="" className="fixed inset-0 z-10 !m-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={() => action()} />;
};
export default BackDropV2;

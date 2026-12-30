import { PagePlaceholder } from "@/components/ui/page-placeholder";

export default function NewsListLoading() {
  return (
    <PagePlaceholder
      variant="cards"
      fullScreen
      title="Memuat daftar berita..."
    />
  );
}

import { PagePlaceholder } from "@/components/ui/page-placeholder";

export default function AuthLoading() {
  return (
    <PagePlaceholder
      variant="auth"
      fullScreen
      title="Memuat halaman autentikasi..."
    />
  );
}

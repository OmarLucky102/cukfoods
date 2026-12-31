import NotFoundContent from "@/components/layout/NotFoundContent";
import { getDictionary } from "@/lib/i18n";

export default function NotFound() {
  return (
    <NotFoundContent
      dicts={{
        ar: getDictionary("ar").pages.notFound,
        en: getDictionary("en").pages.notFound,
      }}
    />
  );
}

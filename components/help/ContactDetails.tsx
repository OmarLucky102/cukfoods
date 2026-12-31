import Icon, { type IconName } from "@/components/ui/Icon";
import { contact, socialLinks } from "@/data/contact";
import type { Dictionary } from "@/lib/i18n";

type ContactDetailsProps = {
  dict: Dictionary["pages"]["contact"];
};

const cardClass =
  "rounded-[24px] border border-cuk-navy/10 bg-cuk-sand p-6 md:p-7";

export default function ContactDetails({ dict }: ContactDetailsProps) {
  const channels: {
    title: string;
    icon: IconName;
    label: string;
    href: string;
  }[] = [
    { title: dict.phoneTitle, icon: "phone", ...contact.phone },
    { title: dict.emailTitle, icon: "mail", ...contact.email },
  ];

  return (
    <section className="container pb-12 md:pb-16">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {channels.map((channel) => (
          <a
            key={channel.href}
            href={channel.href}
            className={`${cardClass} transition hover:border-cuk-orange`}
          >
            <Icon name={channel.icon} className="h-6 w-6 text-cuk-orange" />
            <h2 className="mt-5 text-base font-bold text-cuk-navy">
              {channel.title}
            </h2>
            <p className="mt-2 text-sm leading-7 text-cuk-navy/70">
              <bdi dir="ltr">{channel.label}</bdi>
            </p>
          </a>
        ))}

        <div className={cardClass}>
          <Icon name="clock" className="h-6 w-6 text-cuk-orange" />
          <h2 className="mt-5 text-base font-bold text-cuk-navy">
            {dict.hoursTitle}
          </h2>
          <p className="mt-2 text-sm leading-7 text-cuk-navy/70">
            {dict.hours}
          </p>
        </div>

        <div className={cardClass}>
          <Icon name="heart" className="h-6 w-6 text-cuk-orange" />
          <h2 className="mt-5 text-base font-bold text-cuk-navy">
            {dict.socialTitle}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {socialLinks.map(({ label, href, icon: SocialIcon }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-cuk-navy/15 text-cuk-navy transition hover:border-cuk-orange hover:bg-cuk-orange hover:text-white"
              >
                <SocialIcon size={16} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

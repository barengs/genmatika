import Link from "next/link";
import {
  Bot,
  Brain,
  Check,
  FileSpreadsheet,
  Gamepad2,
  LineChart,
  PenTool,
  Smartphone,
  Video,
  type LucideIcon,
} from "lucide-react";

interface FeaturedProgram {
  slug: string;
  title: string;
  icon: LucideIcon;
  iconBgClass: string;
  checkColorClass: string;
  buttonClass: string;
  items: string[];
}

const FEATURED_PROGRAMS: FeaturedProgram[] = [
  {
    slug: "artificial-intelligence",
    title: "Artificial Intelligence",
    icon: Brain,
    iconBgClass: "bg-[#142D6B]",
    checkColorClass: "text-[#D95F18]",
    buttonClass:
      "border-[#142D6B]/60 text-[#142D6B] hover:border-[#142D6B] hover:bg-[#142D6B]/5",
    items: [
      "AI Fundamental & Prompt Eng.",
      "ChatGPT & LLM Tools",
      "Machine Learning Basics",
      "Computer Vision & Data Science",
    ],
  },
  {
    slug: "robotics-iot",
    title: "Robotics & IoT",
    icon: Bot,
    iconBgClass: "bg-[#EA580C]",
    checkColorClass: "text-[#EA580C]",
    buttonClass:
      "border-[#EA580C]/60 text-[#EA580C] hover:border-[#EA580C] hover:bg-[#EA580C]/5",
    items: [
      "Arduino & ESP32 Dev",
      "Integrasi Sensor & Aktuator",
      "Smart Home Systems",
      "Internet of Things Project",
    ],
  },
  {
    slug: "office-automation",
    title: "Office Automation",
    icon: FileSpreadsheet,
    iconBgClass: "bg-[#163E9C]",
    checkColorClass: "text-[#163E9C]",
    buttonClass:
      "border-[#163E9C]/60 text-[#163E9C] hover:border-[#163E9C] hover:bg-[#163E9C]/5",
    items: [
      "Microsoft Office Expert",
      "Excel Advanced & Dashboard",
      "Google Workspace Tools",
      "Power BI & AI Office",
    ],
  },
  {
    slug: "graphic-design",
    title: "Graphic Design",
    icon: PenTool,
    iconBgClass: "bg-[#D97706]",
    checkColorClass: "text-[#D97706]",
    buttonClass:
      "border-[#D97706]/60 text-[#D97706] hover:border-[#D97706] hover:bg-[#D97706]/5",
    items: [
      "Canva Pro & Photoshop",
      "Adobe Illustrator & CorelDraw",
      "Figma UI/UX Design",
      "Brand Identity & Assets",
    ],
  },
  {
    slug: "video-editing",
    title: "Video Editing",
    icon: Video,
    iconBgClass: "bg-[#B83B0A]",
    checkColorClass: "text-[#B83B0A]",
    buttonClass:
      "border-[#B83B0A]/60 text-[#B83B0A] hover:border-[#B83B0A] hover:bg-[#B83B0A]/5",
    items: [
      "CapCut Desktop & Mobile",
      "Adobe Premiere Pro",
      "DaVinci Resolve Color Grading",
      "Motion Graphic & Content Creator",
    ],
  },
  {
    slug: "animation-game",
    title: "Animation & Game",
    icon: Gamepad2,
    iconBgClass: "bg-[#0D1B4C]",
    checkColorClass: "text-[#0D1B4C]",
    buttonClass:
      "border-[#0D1B4C]/60 text-[#0D1B4C] hover:border-[#0D1B4C] hover:bg-[#0D1B4C]/5",
    items: [
      "Blender 3D Modeling",
      "Unity & Unreal Engine",
      "2D & 3D Animation Basics",
      "Game Mechanics & Rigging",
    ],
  },
  {
    slug: "mobile-app-dev",
    title: "Mobile App Dev",
    icon: Smartphone,
    iconBgClass: "bg-[#E55A0E]",
    checkColorClass: "text-[#E55A0E]",
    buttonClass:
      "border-[#E55A0E]/60 text-[#E55A0E] hover:border-[#E55A0E] hover:bg-[#E55A0E]/5",
    items: [
      "Flutter & Dart Framework",
      "Android Studio & Kotlin",
      "Firebase Backend Integration",
      "React Native Basics",
    ],
  },
  {
    slug: "digital-marketing",
    title: "Digital Marketing",
    icon: LineChart,
    iconBgClass: "bg-[#142F75]",
    checkColorClass: "text-[#142F75]",
    buttonClass:
      "border-[#142F75]/60 text-[#142F75] hover:border-[#142F75] hover:bg-[#142F75]/5",
    items: [
      "SEO & Website Optimization",
      "Meta Ads (FB & Instagram)",
      "Google Ads & Analytics",
      "TikTok Marketing & Marketplace",
    ],
  },
];

export function FeaturedProgramsSection() {
  return (
    <section id="program" className="border-b border-slate-100 bg-white py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold tracking-[0.12em] text-[#EA580C] uppercase">
            Program Unggulan
          </p>
          <h2 className="mt-2.5 text-3xl font-extrabold tracking-tight text-[#0B2857] sm:text-4xl">
            Bidang Pelatihan TIK &amp; Aplikasi
          </h2>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            Pilih program yang sesuai dengan kebutuhan minat dan pengembangan karier Anda.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURED_PROGRAMS.map((program) => {
            const Icon = program.icon;
            return (
              <div
                key={program.slug}
                className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_3px_rgba(11,40,87,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300/90 hover:shadow-md"
              >
                <div
                  className={`mb-6 inline-flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-xs ${program.iconBgClass}`}
                >
                  <Icon className="h-6 w-6" strokeWidth={2} />
                </div>

                <h3 className="text-lg font-bold tracking-tight text-[#0B2857]">
                  {program.title}
                </h3>

                <ul className="mt-4 mb-6 flex-1 space-y-2.5 text-[13px] leading-snug text-slate-600">
                  {program.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${program.checkColorClass}`}
                        strokeWidth={2.5}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <Link
                  href={`/register?program=${program.slug}`}
                  className={`inline-flex h-10 w-full items-center justify-center rounded-lg border bg-white px-4 text-xs font-semibold transition-colors ${program.buttonClass}`}
                >
                  Pilih Program
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

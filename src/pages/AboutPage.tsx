import React, { useEffect, useState } from 'react';
import {
  Building2,
  Clock,
  Info,
  Layers,
  MapPin,
  Network,
  Target,
  UserCheck,
} from 'lucide-react';
import { LIBRARY_ABOUT_INFO } from '../data/mockData';
import { AboutSection, AppRoute } from '../types/library';

interface AboutPageProps {
  initialSection?: AboutSection;
  onNavigate: (route: AppRoute) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({
  initialSection = 'intro',
  onNavigate,
}) => {
  const [section, setSection] = useState<AboutSection>(initialSection);
  const [selectedFloor, setSelectedFloor] = useState<string>('2F');

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const sections: { id: AboutSection; label: string }[] = [
    { id: 'intro', label: '중앙도서관 소개' },
    { id: 'greeting', label: '관장 인사말' },
    { id: 'vision', label: '비전 및 운영 목표' },
    { id: 'history', label: '도서관 연혁' },
    { id: 'organization', label: '조직 및 업무' },
    { id: 'facilities', label: '시설·층별 안내' },
    { id: 'hours', label: '운영시간·휴관일' },
    { id: 'directions', label: '오시는 길' },
  ];

  const activeFacility =
    LIBRARY_ABOUT_INFO.facilities.find((f) => f.floor === selectedFloor) ??
    LIBRARY_ABOUT_INFO.facilities[2];

  return (
    <div className="space-y-8 pb-12">
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
            ABOUT CENTRAL LIBRARY
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            중앙도서관 소개
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            지식과 사람, 문화가 연결되는 공공 디지털 도서관 중앙도서관의 비전과 공간, 운영 안내입니다.
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {sections.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === item.id
                  ? 'bg-[#006EB5] text-white dark:bg-[#C9F56A] dark:text-[#080808]'
                  : 'border border-[#DDE4EC] bg-white text-[#212529] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'intro' && (
        <section className="space-y-6">
          <div className="rounded-lg bg-white border border-[#DDE4EC] p-6 sm:p-8 space-y-3 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
              <Building2 className="h-4 w-4" />
              <span>PUBLIC DIGITAL LIBRARY</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
              {LIBRARY_ABOUT_INFO.intro.title}
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[#212529] dark:text-[#D4D4D4] max-w-3xl">
              {LIBRARY_ABOUT_INFO.intro.lead}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {LIBRARY_ABOUT_INFO.intro.pillars.map((pillar, idx) => (
              <div
                key={pillar.title}
                className="rounded-lg bg-white border border-[#DDE4EC] p-5 space-y-2 shadow-xs dark:bg-[#1A1A1A] dark:border-white/5"
              >
                <span className="font-mono-num text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
                  0{idx + 1}
                </span>
                <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  {pillar.title}
                </h3>
                <p className="text-xs sm:text-sm leading-relaxed text-[#64748B] dark:text-[#A7A7A7]">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {section === 'greeting' && (
        <section className="rounded-lg bg-white border border-[#DDE4EC] p-6 sm:p-10 space-y-6 max-w-4xl shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
          <div className="flex items-center gap-3 border-b border-[#DDE4EC] pb-5 dark:border-white/10">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#D5E7F5] text-[#006EB5] dark:bg-[#C9F56A]/15 dark:text-[#C9F56A]">
              <UserCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                {LIBRARY_ABOUT_INFO.greeting.title}
              </p>
              <h2 className="text-lg sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                {LIBRARY_ABOUT_INFO.greeting.headline}
              </h2>
            </div>
          </div>

          <div className="space-y-4 text-sm sm:text-base leading-relaxed text-[#212529] dark:text-[#D4D4D4]">
            {LIBRARY_ABOUT_INFO.greeting.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>

          <p className="pt-4 border-t border-[#DDE4EC] text-right text-sm font-bold text-[#183B60] dark:border-white/10 dark:text-[#F5F5F5]">
            {LIBRARY_ABOUT_INFO.greeting.signature}
          </p>
        </section>
      )}

      {section === 'vision' && (
        <section className="space-y-6">
          <div className="rounded-lg bg-white border border-[#DDE4EC] p-6 sm:p-8 space-y-3 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="flex items-center gap-2 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
              <Target className="h-4 w-4" />
              <span>MISSION & VISION</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5] leading-snug">
              {LIBRARY_ABOUT_INFO.vision.mission}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {LIBRARY_ABOUT_INFO.vision.values.map((val) => (
              <div
                key={val.code}
                className="rounded-lg bg-white border border-[#DDE4EC] p-5 space-y-2 shadow-xs dark:bg-[#1A1A1A] dark:border-white/5"
              >
                <span className="font-mono-num text-lg font-extrabold text-[#006EB5] dark:text-[#C9F56A]">
                  {val.code}
                </span>
                <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  {val.name}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-[#A7A7A7] leading-relaxed">
                  {val.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-lg bg-white border border-[#DDE4EC] p-6 space-y-3 shadow-xs dark:bg-[#1A1A1A] dark:border-white/5">
            <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              2026년 핵심 운영 목표 (시연)
            </h3>
            <ul className="space-y-2 text-sm text-[#212529] dark:text-[#D4D4D4]">
              {LIBRARY_ABOUT_INFO.vision.goals2026.map((goal) => (
                <li key={goal} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#006EB5] dark:bg-[#C9F56A] shrink-0" />
                  <span>{goal}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {section === 'history' && (
        <section className="rounded-lg bg-white border border-[#DDE4EC] p-6 sm:p-8 space-y-5 max-w-4xl shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
          <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
            중앙도서관 주요 연혁 (시연용 가상 연혁)
          </h2>
          <div className="space-y-4 border-l-2 border-[#006EB5]/40 pl-5 dark:border-[#C9F56A]/40">
            {LIBRARY_ABOUT_INFO.history.map((item) => (
              <div key={item.year} className="relative space-y-1">
                <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full bg-[#006EB5] dark:bg-[#C9F56A]" />
                <p className="font-mono-num text-sm font-extrabold text-[#006EB5] dark:text-[#C9F56A]">
                  {item.year}
                </p>
                <p className="text-sm text-[#212529] dark:text-[#E5E5E5]">{item.event}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {section === 'organization' && (
        <section className="space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
            <Network className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
            <span>중앙도서관 조직 및 부서별 담당 업무</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {LIBRARY_ABOUT_INFO.organization.map((org) => (
              <div
                key={org.team}
                className="rounded-lg bg-white border border-[#DDE4EC] p-5 space-y-2.5 shadow-xs dark:bg-[#1A1A1A] dark:border-white/5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    {org.team}
                  </h3>
                  <span className="rounded bg-[#D5E7F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#006EB5] dark:bg-[#252525] dark:text-[#C9F56A]">
                    {org.location}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#64748B] dark:text-[#A7A7A7]">
                  {org.role}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {section === 'facilities' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Floor Selector */}
          <div className="lg:col-span-5 rounded-lg bg-white border border-[#DDE4EC] p-5 space-y-4 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                중앙도서관 층별 안내도 (B1F ~ 4F)
              </h2>
            </div>
            <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
              층을 선택하면 해당 층의 상세 시설과 이용 공간을 확인할 수 있습니다.
            </p>

            <div className="space-y-2">
              {LIBRARY_ABOUT_INFO.facilities.map((fac) => {
                const isSelected = fac.floor === activeFacility.floor;
                return (
                  <button
                    key={fac.floor}
                    type="button"
                    onClick={() => setSelectedFloor(fac.floor)}
                    className={`flex w-full items-center justify-between rounded-lg p-3.5 text-left transition-all ${
                      isSelected
                        ? 'bg-[#D5E7F5] ring-2 ring-[#006EB5] dark:bg-[#252525] dark:ring-[#C9F56A]'
                        : 'border border-[#DDE4EC] bg-[#F5F7FA] hover:bg-[#EAF2F8] dark:border-transparent dark:bg-[#202020] dark:hover:bg-[#262626]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-10 w-12 shrink-0 items-center justify-center rounded border border-black/10 font-mono-num text-sm font-extrabold text-[#080808]"
                        style={{ backgroundColor: fac.accent }}
                      >
                        {fac.floor}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                          {fac.name}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B] dark:text-[#A7A7A7]">
                          {fac.rooms.join(' · ')}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Floor Detail Panel */}
          <div className="lg:col-span-7 rounded-lg bg-white border border-[#DDE4EC] p-6 space-y-5 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="flex items-center gap-3 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
              <span
                className="flex h-12 w-16 items-center justify-center rounded-lg border border-black/10 font-mono-num text-lg font-extrabold text-[#080808]"
                style={{ backgroundColor: activeFacility.accent }}
              >
                {activeFacility.floor}
              </span>
              <div>
                <p className="text-xs font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                  층별 공간 상세 안내
                </p>
                <h3 className="text-xl font-extrabold text-[#183B60] dark:text-[#F5F5F5]">
                  {activeFacility.name}
                </h3>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#212529] dark:text-[#D4D4D4]">
              {activeFacility.description}
            </p>

            <div>
              <h4 className="mb-2.5 text-xs font-bold text-[#64748B] dark:text-[#A7A7A7]">
                주요 배치 시설
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeFacility.rooms.map((room) => (
                  <div
                    key={room}
                    className="rounded-lg border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-3 text-sm font-semibold text-[#183B60] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5]"
                  >
                    {room}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#DDE4EC] dark:border-white/10">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'services', section: 'devices' })}
                className="rounded-full border border-[#DDE4EC] bg-[#EAF2F8] px-4 py-2 text-xs font-semibold text-[#183B60] hover:bg-[#D5E7F5] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                3층 노트북·태블릿 대여 안내
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'services', section: 'print' })}
                className="rounded-full border border-[#DDE4EC] bg-[#EAF2F8] px-4 py-2 text-xs font-semibold text-[#183B60] hover:bg-[#D5E7F5] dark:border-transparent dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                복사·인쇄·스캔 안내
              </button>
            </div>
          </div>
        </section>
      )}

      {section === 'hours' && (
        <section className="space-y-6">
          <div className="flex items-start gap-2.5 rounded-lg bg-[#EAF2F8] p-4 border border-[#DDE4EC] text-xs text-[#212529] dark:bg-[#202020] dark:border-white/10 dark:text-[#D4D4D4]">
            <Info className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A] mt-0.5" />
            <span>{LIBRARY_ABOUT_INFO.hours.notice}</span>
          </div>

          <div className="rounded-lg bg-white border border-[#DDE4EC] p-5 overflow-x-auto shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="mb-3 flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                자료실 및 공간별 운영시간 (시연 기준)
              </h2>
            </div>
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#DDE4EC] text-[#64748B] dark:border-white/10 dark:text-[#A7A7A7]">
                  <th className="py-2.5 pr-4">자료실 / 공간</th>
                  <th className="py-2.5 px-3">평일 (화~금)</th>
                  <th className="py-2.5 px-3">주말 (토·일)</th>
                  <th className="py-2.5 pl-3">비고</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                {LIBRARY_ABOUT_INFO.hours.rooms.map((row) => (
                  <tr
                    key={row.room}
                    className="hover:bg-[#EAF2F8]/60 dark:hover:bg-[#222222]"
                  >
                    <td className="py-3 pr-4 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                      {row.room}
                    </td>
                    <td className="py-3 px-3 font-mono-num font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                      {row.weekday}
                    </td>
                    <td className="py-3 px-3 font-mono-num text-[#212529] dark:text-[#F5F5F5]">
                      {row.weekend}
                    </td>
                    <td className="py-3 pl-3 text-[#64748B] dark:text-[#A7A7A7]">
                      {row.note}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg bg-white border border-[#DDE4EC] p-6 space-y-3 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
            <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              휴관일 안내
            </h3>
            <ul className="space-y-2 text-sm text-[#212529] dark:text-[#D4D4D4]">
              {LIBRARY_ABOUT_INFO.hours.closedDays.map((day) => (
                <li key={day} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#C62828] dark:bg-[#C9F56A] shrink-0" />
                  <span>{day}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {section === 'directions' && (
        <section className="space-y-5 max-w-4xl">
          <div className="rounded-lg bg-white border border-[#DDE4EC] p-6 space-y-4 shadow-xs dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="flex items-center gap-2 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
              <MapPin className="h-4 w-4" />
              <span>위치 및 교통 안내 (등록 대기)</span>
            </div>
            <h2 className="text-xl font-bold text-[#183B60] dark:text-[#F5F5F5]">
              중앙도서관 오시는 길
            </h2>
            <p className="text-sm text-[#212529] dark:text-[#D4D4D4] leading-relaxed">
              {LIBRARY_ABOUT_INFO.directions.statusNotice}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {LIBRARY_ABOUT_INFO.directions.placeholders.map((item) => (
              <div
                key={item.label}
                className="rounded-lg bg-white border border-[#DDE4EC] p-5 space-y-1.5 shadow-xs dark:bg-[#1A1A1A] dark:border-white/5"
              >
                <p className="text-xs font-semibold text-[#64748B] dark:text-[#A7A7A7]">
                  {item.label}
                </p>
                <p className="text-sm font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  {item.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

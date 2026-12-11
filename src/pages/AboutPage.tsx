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
          <p className="text-[11px] font-bold tracking-[0.14em] text-[#006EB5] dark:text-[#C9F56A]">
            ABOUT CENTRAL LIBRARY
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183B60] dark:text-[#F5F5F5]">
            중앙도서관 소개
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#A7A7A7]">
            지식과 사람, 문화가 연결되는 공공 디지털 도서관 중앙도서관의 비전과 공간, 운영 안내입니다.
          </p>
        </div>

        <nav className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-[#DDE4EC] dark:border-white/10">
          {sections.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`border-b-2 -mb-[1px] py-2.5 text-xs sm:text-sm transition-colors whitespace-nowrap ${
                section === item.id
                  ? 'border-[#006EB5] font-bold text-[#183B60] dark:border-[#C9F56A] dark:text-[#C9F56A]'
                  : 'border-transparent font-medium text-[#64748B] hover:text-[#183B60] dark:text-[#A7A7A7] dark:hover:text-[#F5F5F5]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      {section === 'intro' && (
        <section className="space-y-6">
          <div className="border-b border-[#DDE4EC] pb-6 space-y-3 dark:border-white/10">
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

          <div className="border border-[#DDE4EC] bg-white grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10 dark:divide-white/10">
            {LIBRARY_ABOUT_INFO.intro.pillars.map((pillar, idx) => (
              <div
                key={pillar.title}
                className="p-6 space-y-2"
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
        <section className="border border-[#DDE4EC] bg-white p-6 sm:p-10 space-y-6 max-w-4xl dark:bg-[#1A1A1A] dark:border-white/10">
          <div className="flex items-center gap-3.5 border-b border-[#DDE4EC] pb-5 dark:border-white/10">
            <div className="flex h-11 w-11 items-center justify-center rounded-sm bg-[#EAF2F8] text-[#006EB5] border border-[#DDE4EC] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]">
              <UserCheck className="h-5 w-5" />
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
          <div className="border-l-2 border-[#183B60] pl-5 py-1 space-y-2 dark:border-[#C9F56A]">
            <div className="flex items-center gap-2 text-xs font-bold text-[#006EB5] dark:text-[#C9F56A]">
              <Target className="h-4 w-4" />
              <span>MISSION &amp; VISION</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#183B60] dark:text-[#F5F5F5] leading-snug">
              {LIBRARY_ABOUT_INFO.vision.mission}
            </h2>
          </div>

          <div className="border border-[#DDE4EC] bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10 dark:divide-white/10">
            {LIBRARY_ABOUT_INFO.vision.values.map((val) => (
              <div
                key={val.code}
                className="p-5 space-y-2"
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

          <div className="border border-[#DDE4EC] bg-white p-6 space-y-3 dark:bg-[#1A1A1A] dark:border-white/10">
            <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              2026년 핵심 운영 목표 (시연)
            </h3>
            <ul className="divide-y divide-[#DDE4EC] text-sm text-[#212529] dark:divide-white/5 dark:text-[#D4D4D4]">
              {LIBRARY_ABOUT_INFO.vision.goals2026.map((goal) => (
                <li key={goal} className="flex items-start gap-2.5 py-2.5 first:pt-1 last:pb-0">
                  <span className="mt-2 h-1.5 w-1.5 rounded-sm bg-[#006EB5] dark:bg-[#C9F56A] shrink-0" />
                  <span>{goal}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {section === 'history' && (
        <section className="space-y-5 max-w-4xl">
          <h2 className="border-b border-[#DDE4EC] pb-3 text-xl font-bold text-[#183B60] dark:border-white/10 dark:text-[#F5F5F5]">
            중앙도서관 주요 연혁 (시연용 가상 연혁)
          </h2>
          <div className="space-y-5 border-l-2 border-[#006EB5]/40 pl-5 dark:border-[#C9F56A]/40">
            {LIBRARY_ABOUT_INFO.history.map((item) => (
              <div key={item.year} className="relative space-y-1">
                <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-sm bg-[#006EB5] dark:bg-[#C9F56A]" />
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
          <div className="flex items-center gap-2 border-b border-[#DDE4EC] pb-3 text-sm font-bold text-[#183B60] dark:border-white/10 dark:text-[#F5F5F5]">
            <Network className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
            <span>중앙도서관 조직 및 부서별 담당 업무</span>
          </div>
          <div className="border border-[#DDE4EC] bg-white grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-x divide-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10 dark:divide-white/10">
            {LIBRARY_ABOUT_INFO.organization.map((org) => (
              <div
                key={org.team}
                className="p-5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                    {org.team}
                  </h3>
                  <span className="rounded-sm bg-[#EAF2F8] border border-[#DDE4EC] px-2 py-0.5 text-[11px] font-semibold text-[#006EB5] dark:border-white/10 dark:bg-[#252525] dark:text-[#C9F56A]">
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
          <div className="lg:col-span-5 border border-[#DDE4EC] bg-white dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="border-b border-[#DDE4EC] p-4 space-y-1 dark:border-white/10">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
                <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                  중앙도서관 층별 안내도 (B1F ~ 4F)
                </h2>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#A7A7A7]">
                층을 선택하면 해당 층의 상세 시설과 이용 공간을 확인할 수 있습니다.
              </p>
            </div>

            <div className="divide-y divide-[#DDE4EC] dark:divide-white/5">
              {LIBRARY_ABOUT_INFO.facilities.map((fac) => {
                const isSelected = fac.floor === activeFacility.floor;
                return (
                  <button
                    key={fac.floor}
                    type="button"
                    onClick={() => setSelectedFloor(fac.floor)}
                    className={`flex w-full items-center justify-between p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#EAF2F8] border-l-4 border-[#006EB5] dark:bg-[#252525] dark:border-[#C9F56A]'
                        : 'hover:bg-[#F5F7FA] dark:hover:bg-[#202020]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-9 w-12 shrink-0 items-center justify-center rounded-sm border border-black/10 font-mono-num text-sm font-extrabold text-[#080808]"
                        style={{ backgroundColor: fac.accent }}
                      >
                        {fac.floor}
                      </span>
                      <div className="min-w-0">
                        <p className={`text-sm font-bold ${isSelected ? 'text-[#006EB5] dark:text-[#C9F56A]' : 'text-[#183B60] dark:text-[#F5F5F5]'}`}>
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
          <div className="lg:col-span-7 border border-[#DDE4EC] bg-white p-6 space-y-5 dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="flex items-center gap-3 border-b border-[#DDE4EC] pb-4 dark:border-white/10">
              <span
                className="flex h-11 w-14 items-center justify-center rounded-sm border border-black/10 font-mono-num text-lg font-extrabold text-[#080808]"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeFacility.rooms.map((room) => (
                  <div
                    key={room}
                    className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2.5 text-sm font-semibold text-[#183B60] dark:border-white/10 dark:bg-[#222222] dark:text-[#F5F5F5]"
                  >
                    {room}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-[#DDE4EC] dark:border-white/10">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'services', section: 'devices' })}
                className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                3층 노트북·태블릿 대여 안내
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'services', section: 'print' })}
                className="rounded-sm border border-[#DDE4EC] bg-[#F5F7FA] px-4 py-2 text-xs font-semibold text-[#183B60] hover:bg-[#EAF2F8] dark:border-white/10 dark:bg-[#252525] dark:text-[#F5F5F5] dark:hover:bg-[#323232]"
              >
                복사·인쇄·스캔 안내
              </button>
            </div>
          </div>
        </section>
      )}

      {section === 'hours' && (
        <section className="space-y-6">
          <div className="flex items-start gap-2.5 rounded-sm bg-[#F5F7FA] p-4 border border-[#DDE4EC] text-xs text-[#212529] dark:bg-[#1A1A1A] dark:border-white/10 dark:text-[#D4D4D4]">
            <Info className="h-4 w-4 shrink-0 text-[#006EB5] dark:text-[#C9F56A] mt-0.5" />
            <span>{LIBRARY_ABOUT_INFO.hours.notice}</span>
          </div>

          <div className="border border-[#DDE4EC] bg-white dark:bg-[#1A1A1A] dark:border-white/10">
            <div className="flex items-center gap-2 border-b border-[#DDE4EC] px-5 py-3.5 dark:border-white/10">
              <Clock className="h-4 w-4 text-[#006EB5] dark:text-[#C9F56A]" />
              <h2 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
                자료실 및 공간별 운영시간 (시연 기준)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#DDE4EC] bg-[#F5F7FA] text-[#64748B] dark:bg-[#202020] dark:border-white/10 dark:text-[#A7A7A7]">
                    <th className="py-2.5 px-5">자료실 / 공간</th>
                    <th className="py-2.5 px-3">평일 (화~금)</th>
                    <th className="py-2.5 px-3">주말 (토·일)</th>
                    <th className="py-2.5 px-5">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE4EC] dark:divide-white/5">
                  {LIBRARY_ABOUT_INFO.hours.rooms.map((row) => (
                    <tr
                      key={row.room}
                      className="hover:bg-[#F5F7FA] dark:hover:bg-[#222222]"
                    >
                      <td className="py-3 px-5 font-bold text-[#183B60] dark:text-[#F5F5F5]">
                        {row.room}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-semibold text-[#006EB5] dark:text-[#C9F56A]">
                        {row.weekday}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-[#212529] dark:text-[#F5F5F5]">
                        {row.weekend}
                      </td>
                      <td className="py-3 px-5 text-[#64748B] dark:text-[#A7A7A7]">
                        {row.note}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-[#DDE4EC] bg-white p-6 space-y-3 dark:bg-[#1A1A1A] dark:border-white/10">
            <h3 className="text-base font-bold text-[#183B60] dark:text-[#F5F5F5]">
              휴관일 안내
            </h3>
            <ul className="divide-y divide-[#DDE4EC] text-sm text-[#212529] dark:divide-white/5 dark:text-[#D4D4D4]">
              {LIBRARY_ABOUT_INFO.hours.closedDays.map((day) => (
                <li key={day} className="flex items-start gap-2.5 py-2.5 first:pt-1 last:pb-0">
                  <span className="mt-2 h-1.5 w-1.5 rounded-sm bg-[#C62828] dark:bg-[#C9F56A] shrink-0" />
                  <span>{day}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {section === 'directions' && (
        <section className="space-y-6 max-w-4xl">
          <div className="border-b border-[#DDE4EC] pb-5 space-y-2.5 dark:border-white/10">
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

          <div className="border border-[#DDE4EC] bg-white grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-x divide-[#DDE4EC] dark:bg-[#1A1A1A] dark:border-white/10 dark:divide-white/10">
            {LIBRARY_ABOUT_INFO.directions.placeholders.map((item) => (
              <div
                key={item.label}
                className="p-5 space-y-1.5"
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

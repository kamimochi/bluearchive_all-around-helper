"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, List, Search, X } from "lucide-react";
import { StudentStatSimulator } from "@/components/students/StudentStatSimulator";
import {
  ATTACK_TYPES,
  TERRAIN_KEYS,
  TERRAIN_LABELS,
  type AttackType,
  type TerrainKey,
} from "@/lib/damageCalc";
import { includesHiragana } from "@/lib/searchQueryParser";
import type {
  CalculatedStudentStats,
  StudentBuildState,
} from "@/lib/studentStatCalc";
import {
  ARMOR_BADGE_CLASS,
  ATTACK_BADGE_CLASS,
  POPULAR_ATTACKER_IDS,
  buildSimulatorAlts,
  getAdaptIconUrl,
  getStudentIconUrl,
  getTerrainIconUrl,
  type CatalogStudent,
} from "./types";

interface AttackerBuildPanelProps {
  students: CatalogStudent[];
  studentsById: Map<number, CatalogStudent>;
  selectedStudent: CatalogStudent | null;
  onSelectStudent: (student: CatalogStudent) => void;
  build: StudentBuildState;
  onChangeBuild: React.Dispatch<React.SetStateAction<StudentBuildState>>;
  calculated: CalculatedStudentStats | null;
  terrain: TerrainKey;
  onChangeTerrain: (t: TerrainKey) => void;
  terrainInfo: { index: number; grade: string; boosted: boolean };
}

export function AttackerBuildPanel({
  students,
  studentsById,
  selectedStudent,
  onSelectStudent,
  build,
  onChangeBuild,
  calculated,
  terrain,
  onChangeTerrain,
  terrainInfo,
}: AttackerBuildPanelProps) {
  const [studentQuery, setStudentQuery] = useState("");
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterAtkFilter, setRosterAtkFilter] = useState<AttackType | "ALL">(
    "ALL"
  );
  const [rosterSquadFilter, setRosterSquadFilter] = useState<
    "ALL" | "STRIKER" | "SPECIAL"
  >("ALL");

  const searchCandidates = useMemo(() => {
    const q = studentQuery.trim();
    if (!q) {
      const popular = POPULAR_ATTACKER_IDS.map((id) =>
        studentsById.get(id)
      ).filter((s): s is CatalogStudent => Boolean(s));
      return popular.length > 0 ? popular : students.slice(0, 12);
    }
    return students
      .filter(
        (s) =>
          includesHiragana(s.name, q) ||
          (s.fullRuby && includesHiragana(s.fullRuby, q)) ||
          (s.searchTags && includesHiragana(s.searchTags, q))
      )
      .slice(0, 24);
  }, [students, studentsById, studentQuery]);

  const rosterStudents = useMemo(() => {
    return students.filter((s) => {
      if (rosterAtkFilter !== "ALL" && s.bulletType !== rosterAtkFilter) {
        return false;
      }
      if (rosterSquadFilter !== "ALL" && s.squadType !== rosterSquadFilter) {
        return false;
      }
      if (studentQuery.trim()) {
        return (
          includesHiragana(s.name, studentQuery) ||
          (s.fullRuby && includesHiragana(s.fullRuby, studentQuery)) ||
          (s.searchTags && includesHiragana(s.searchTags, studentQuery))
        );
      }
      return true;
    });
  }, [students, rosterAtkFilter, rosterSquadFilter, studentQuery]);

  const simulatorAlts = useMemo(
    () =>
      selectedStudent
        ? buildSimulatorAlts(selectedStudent, studentsById)
        : [],
    [selectedStudent, studentsById]
  );

  const cycleTerrain = () => {
    const idx = TERRAIN_KEYS.indexOf(terrain);
    onChangeTerrain(TERRAIN_KEYS[(idx + 1) % TERRAIN_KEYS.length]);
  };

  return (
    <div className="space-y-3">
      {/* Top Search & Roster Bar */}
      <div className="relative z-20 flex items-center gap-2">
        <div className="relative flex-1">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#e6ebf1] border border-slate-200/90 shadow-xs">
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="text"
              value={studentQuery}
              onFocus={() => setSearchDropdownOpen(true)}
              onChange={(e) => {
                setStudentQuery(e.target.value);
                setSearchDropdownOpen(true);
              }}
              placeholder="生徒"
              className="w-full bg-transparent text-sm font-bold text-slate-800 placeholder:text-slate-500 focus:outline-none"
            />
            {studentQuery && (
              <button
                type="button"
                onClick={() => setStudentQuery("")}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setSearchDropdownOpen(false)}
              />
              <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-2xl bg-white border border-slate-200 shadow-xl p-2 max-h-80 overflow-y-auto">
                {!studentQuery.trim() && (
                  <div className="px-2 py-1 text-[10px] font-black text-slate-400">
                    よく使う生徒
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {searchCandidates.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelectStudent(s);
                      setStudentQuery("");
                      setSearchDropdownOpen(false);
                    }}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-xl text-left transition cursor-pointer ${
                      s.id === selectedStudent?.id
                        ? "bg-sky-50 ring-1 ring-sky-400"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <img
                      src={getStudentIconUrl(s.id)}
                      alt={s.name}
                      className="w-8 h-8 rounded-lg object-cover bg-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-slate-900 truncate">
                        {s.name}
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span
                          className={`px-1.5 py-0 rounded text-[9px] font-black ${
                            ATTACK_BADGE_CLASS[s.bulletType]
                          }`}
                        >
                          {s.bulletType}
                        </span>
                        <span className="text-[10px] font-bold text-slate-500">
                          {s.tacticRole}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
                </div>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setRosterOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#e6ebf1] border border-slate-200/90 text-xs font-black text-slate-800 hover:bg-white transition shadow-xs cursor-pointer shrink-0"
        >
          <List className="w-4 h-4" />
          <span>一覧</span>
        </button>
      </div>

      {/* Character Header Card */}
      {selectedStudent && (
        <section className="rounded-2xl bg-[#e6ebf1] border border-slate-200/90 shadow-sm p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={getStudentIconUrl(selectedStudent.id)}
              alt={selectedStudent.name}
              className="w-14 h-14 rounded-2xl object-cover bg-slate-200 border border-white shadow-xs shrink-0"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <h2 className="text-base sm:text-lg font-black italic tracking-tight text-slate-900 truncate">
                  {selectedStudent.name}
                </h2>
                <Link
                  href={`/students?id=${selectedStudent.id}`}
                  title="生徒DBへ"
                  className="text-slate-400 hover:text-sky-700 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black italic text-white ${
                    selectedStudent.squadType === "SPECIAL"
                      ? "bg-[#0094d8]"
                      : "bg-rose-600"
                  }`}
                >
                  {selectedStudent.squadType}
                </span>
                {selectedStudent.tacticRole && (
                  <span className="px-2 py-0.5 rounded-full bg-white/90 text-[10px] font-extrabold text-slate-700">
                    {selectedStudent.tacticRole}
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    ATTACK_BADGE_CLASS[selectedStudent.bulletType]
                  }`}
                >
                  {selectedStudent.bulletType}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${
                    ARMOR_BADGE_CLASS[selectedStudent.armorType]
                  }`}
                >
                  {selectedStudent.armorType}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={cycleTerrain}
            title={`${TERRAIN_LABELS[terrain]} (${terrainInfo.grade})`}
            className="flex flex-col items-center gap-1 p-1.5 rounded-xl bg-white border border-slate-200/80 hover:border-sky-400 transition cursor-pointer shrink-0"
          >
            <span className="w-6 h-6 rounded-md bg-slate-800 flex items-center justify-center">
              <img
                src={getTerrainIconUrl(terrain)}
                alt={TERRAIN_LABELS[terrain]}
                className="w-4 h-4 object-contain"
              />
            </span>
            <img
              src={getAdaptIconUrl(terrainInfo.index)}
              alt={terrainInfo.grade}
              className="w-6 h-6 object-contain"
            />
          </button>
        </section>
      )}

      {/* Student DB Stat Simulator Component (Direct Reuse) */}
      {selectedStudent && calculated && (
        <StudentStatSimulator
          student={{
            ...selectedStudent,
            cover: Boolean(selectedStudent.cover),
          }}
          alts={simulatorAlts}
          build={build}
          onChangeBuild={onChangeBuild}
          calculated={calculated}
        />
      )}

      {/* Full Roster Picker Modal */}
      {rosterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={studentQuery}
                  onChange={(e) => setStudentQuery(e.target.value)}
                  placeholder="生徒名・ルビで絞り込み"
                  autoFocus
                  className="w-full text-sm font-bold text-slate-800 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setRosterOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRosterAtkFilter("ALL")}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-black cursor-pointer ${
                  rosterAtkFilter === "ALL"
                    ? "bg-slate-800 text-white"
                    : "bg-white text-slate-600 border border-slate-200"
                }`}
              >
                全属性
              </button>
              {ATTACK_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setRosterAtkFilter(t)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black cursor-pointer ${
                    rosterAtkFilter === t
                      ? ATTACK_BADGE_CLASS[t]
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {t}
                </button>
              ))}
              <span className="mx-1 text-slate-300">|</span>
              {(["ALL", "STRIKER", "SPECIAL"] as const).map((sq) => (
                <button
                  key={sq}
                  type="button"
                  onClick={() => setRosterSquadFilter(sq)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black cursor-pointer ${
                    rosterSquadFilter === sq
                      ? "bg-[#0094d8] text-white"
                      : "bg-white text-slate-600 border border-slate-200"
                  }`}
                >
                  {sq === "ALL" ? "すべて" : sq}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2">
              {rosterStudents.map((s) => {
                const active = s.id === selectedStudent?.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelectStudent(s);
                      setRosterOpen(false);
                      setStudentQuery("");
                    }}
                    className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-center transition cursor-pointer ${
                      active
                        ? "bg-sky-50 border-sky-400 ring-2 ring-sky-300"
                        : "bg-white border-slate-200 hover:border-sky-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="relative">
                      <img
                        src={getStudentIconUrl(s.id)}
                        alt={s.name}
                        loading="lazy"
                        className="w-12 h-12 rounded-xl object-cover bg-slate-200"
                      />
                      <span
                        className={`absolute -bottom-1 -right-1 px-1 py-0 rounded text-[8px] font-black ${
                          ATTACK_BADGE_CLASS[s.bulletType]
                        }`}
                      >
                        {s.bulletType.slice(0, 1)}
                      </span>
                    </div>
                    <span className="text-[11px] font-extrabold text-slate-800 line-clamp-1 w-full">
                      {s.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

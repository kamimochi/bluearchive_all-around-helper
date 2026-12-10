"use client";

import React from "react";
import { MAIN_SCHOOLS, type AnalyzedStudent, type FullAnalyticsReport } from "@/lib/analyticsEngine";
import { ARMORS, ARMOR_BADGE, BULLETS, BULLET_BADGE } from "./shared";

interface AnalyticsCombatTabProps {
  report: FullAnalyticsReport;
  combatFilteredStudents: AnalyzedStudent[];
  combatCells: Map<string, AnalyzedStudent[]>;
  combatSquadFilter: string;
  setCombatSquadFilter: (val: string) => void;
  combatRoleFilter: string;
  setCombatRoleFilter: (val: string) => void;
  combatSchoolFilter: string;
  setCombatSchoolFilter: (val: string) => void;
  openDrawer: (
    title: string,
    students: AnalyzedStudent[],
    subtitle?: string
  ) => void;
}

export function AnalyticsCombatTab({
  report,
  combatFilteredStudents,
  combatCells,
  combatSquadFilter,
  setCombatSquadFilter,
  combatRoleFilter,
  setCombatRoleFilter,
  combatSchoolFilter,
  setCombatSchoolFilter,
  openDrawer,
}: AnalyticsCombatTabProps) {
  return (
    <section className="bg-white rounded-2xl border border-sky-200/80 p-4 sm:p-5 shadow-2xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-black text-[#163a63]">
            攻撃タイプ × 防御タイプ 分布マトリクス（計{" "}
            {combatFilteredStudents.length}名）
          </h2>
          <p className="text-[11px] text-slate-500">
            人数が少ない希少枠（0〜2名）が分かり、セルをクリックで該当生徒一覧を確認できます。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={combatSquadFilter}
            onChange={(e) => setCombatSquadFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <option value="ALL">部隊：すべて</option>
            <option value="STRIKER">STRIKER</option>
            <option value="SPECIAL">SPECIAL</option>
          </select>
          <select
            value={combatRoleFilter}
            onChange={(e) => setCombatRoleFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <option value="ALL">役割：すべて</option>
            <option value="アタッカー">アタッカー</option>
            <option value="タンク">タンク</option>
            <option value="サポーター">サポーター</option>
            <option value="ヒーラー">ヒーラー</option>
            <option value="T.S">T.S</option>
          </select>
          <select
            value={combatSchoolFilter}
            onChange={(e) => setCombatSchoolFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <option value="ALL">学園：すべて</option>
            {MAIN_SCHOOLS.map((sc) => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
            {report.schoolStats
              .filter((s) => s.group === "sub")
              .map((s) => (
                <option key={s.school} value={s.school}>
                  {s.school}
                </option>
              ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse min-w-[620px]">
          <thead>
            <tr>
              <th className="p-2 text-left text-[11px] font-black text-slate-500 border-b border-sky-100">
                攻撃 ＼ 防御
              </th>
              {ARMORS.map((armor) => (
                <th
                  key={armor}
                  className="p-2 text-center border-b border-sky-100"
                >
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-black ${
                      ARMOR_BADGE[armor] || ""
                    }`}
                  >
                    {armor}
                  </span>
                </th>
              ))}
              <th className="p-2 text-center text-[11px] font-black text-slate-500 border-b border-sky-100">
                合計
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {BULLETS.map((bullet) => {
              const rowList = combatFilteredStudents.filter(
                (s) => s.bulletType === bullet
              );
              return (
                <tr key={bullet}>
                  <td className="p-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[11px] font-black ${
                        BULLET_BADGE[bullet] || ""
                      }`}
                    >
                      {bullet}
                    </span>
                  </td>
                  {ARMORS.map((armor) => {
                    const cellList =
                      combatCells.get(`${bullet}::${armor}`) || [];
                    const count = cellList.length;
                    const isScarce = count > 0 && count <= 2;
                    return (
                      <td key={armor} className="p-1.5 text-center">
                        <button
                          type="button"
                          disabled={count === 0}
                          onClick={() =>
                            openDrawer(
                              `${bullet} × ${armor}（${count}名）`,
                              cellList
                            )
                          }
                          className={`w-full py-2.5 px-2 rounded-xl border font-black transition ${
                            count === 0
                              ? "bg-slate-50 border-slate-100 text-slate-300 cursor-default"
                              : isScarce
                                ? "bg-amber-50 border-amber-200 text-amber-800 hover:border-amber-400 cursor-pointer"
                                : "bg-sky-50/70 border-sky-200 text-[#163a63] hover:border-[#00aeef] cursor-pointer"
                          }`}
                        >
                          <div className="text-sm">{count}名</div>
                          {isScarce && (
                            <div className="text-[9px] text-amber-700 font-bold">
                              希少枠
                            </div>
                          )}
                        </button>
                      </td>
                    );
                  })}
                  <td className="p-2 text-center font-black text-slate-700">
                    {rowList.length}名
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

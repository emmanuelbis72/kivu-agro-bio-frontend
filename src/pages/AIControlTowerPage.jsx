import { useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import SectionTitle from "../components/ui/SectionTitle";
import StatCard from "../components/ui/StatCard";
import TableCard from "../components/ui/TableCard";

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("fr-FR").format(date);
}

function formatDateTime(value) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

function getBadgeClass(level) {
  const normalized = String(level || "").toLowerCase();

  if (["critical", "failed", "rejected"].includes(normalized)) {
    return "bg-red-100 text-red-700";
  }

  if (["high", "running", "pending", "approved"].includes(normalized)) {
    return "bg-amber-100 text-amber-700";
  }

  if (["medium", "queued", "proposed"].includes(normalized)) {
    return "bg-blue-100 text-blue-700";
  }

  return "bg-emerald-100 text-emerald-700";
}

function formatNumber(value) {
  return new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function formatMoney(value) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "USD"
  }).format(Number(value || 0));
}

function formatTarget(row) {
  if (row?.target_amount === null || row?.target_amount === undefined) {
    return row?.amount_at_stake ? formatMoney(row.amount_at_stake) : "-";
  }

  return row.target_unit === "unites"
    ? `${formatNumber(row.target_amount)} unités`
    : formatMoney(row.target_amount);
}

export default function AIControlTowerPage() {
  const [alerts, setAlerts] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [history, setHistory] = useState([]);
  const [forecasts, setForecasts] = useState([]);
  const [customerScores, setCustomerScores] = useState([]);
  const [scoringSummary, setScoringSummary] = useState(null);

  const [loading, setLoading] = useState(true);
  const [syncLoading, setSyncLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function fetchControlTower() {
    try {
      setLoading(true);
      setError("");

      const results = await Promise.allSettled([
        api.get("/ai/alerts"),
        api.get("/ai/recommendations"),
        api.get("/ai/history"),
        api.get("/ai/forecasts"),
        api.get("/ai-scoring/customers", {
          params: { sync: "false" }
        }),
        api.get("/ai-scoring/summary")
      ]);

      const [
        alertsRes,
        recommendationsRes,
        historyRes,
        forecastsRes,
        customerScoresRes,
        scoringSummaryRes
      ] = results;
      const errors = [];

      if (alertsRes.status === "fulfilled") {
        setAlerts(alertsRes.value.data.data || []);
      } else {
        setAlerts([]);
        errors.push("alertes");
      }

      if (recommendationsRes.status === "fulfilled") {
        setRecommendations(recommendationsRes.value.data.data || []);
      } else {
        setRecommendations([]);
        errors.push("recommandations");
      }

      if (historyRes.status === "fulfilled") {
        setHistory(historyRes.value.data.data || []);
      } else {
        setHistory([]);
        errors.push("historique IA");
      }

      if (forecastsRes.status === "fulfilled") {
        setForecasts(forecastsRes.value.data.data || []);
      } else {
        setForecasts([]);
        errors.push("previsions");
      }

      if (customerScoresRes.status === "fulfilled") {
        setCustomerScores(customerScoresRes.value.data.data || []);
      } else {
        setCustomerScores([]);
        errors.push("scores clients");
      }

      if (scoringSummaryRes.status === "fulfilled") {
        setScoringSummary(scoringSummaryRes.value.data.data || null);
      } else {
        setScoringSummary(null);
        errors.push("mission IA");
      }

      if (errors.length > 0) {
        setError(
          `Certaines donnees de la tour de controle IA n ont pas pu etre chargees : ${errors.join(", ")}.`
        );
      }
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de charger la tour de contrôle IA."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchControlTower();
  }, []);

  async function handleSyncAll() {
    try {
      setSyncLoading(true);
      setError("");
      setSuccessMessage("");

      await Promise.all([
        api.post("/ai/alerts/sync"),
        api.post("/ai/forecasts/sync"),
        api.post("/ai-scoring/customers/sync")
      ]);

      setSuccessMessage("Les données IA ont été synchronisées avec succès.");
      await fetchControlTower();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Impossible de synchroniser les données IA."
      );
    } finally {
      setSyncLoading(false);
    }
  }

  const openAlertsCount = useMemo(
    () => alerts.filter((item) => item.resolution_state !== "resolved").length,
    [alerts]
  );

  const proposedRecommendationsCount = useMemo(
    () =>
      recommendations.filter((item) =>
        ["proposed", "approved"].includes(String(item.decision_state || "").toLowerCase())
      ).length,
    [recommendations]
  );

  const latestForecastDate = useMemo(() => {
    if (forecasts.length === 0) {
      return "-";
    }

    return formatDateTime(forecasts[0].created_at);
  }, [forecasts]);

  const executiveTower = scoringSummary?.executive_control_tower || {};
  const actionPlan = useMemo(() => {
    if (Array.isArray(executiveTower.action_plan)) {
      return executiveTower.action_plan;
    }

    return alerts
      .map((item) => item.practical_action || item.alert_payload?.practical_action)
      .filter(Boolean);
  }, [alerts, executiveTower.action_plan]);
  const prioritiesToday = useMemo(
    () =>
      (Array.isArray(executiveTower.priorities_today)
        ? executiveTower.priorities_today
        : actionPlan.filter((item) => Number(item.deadline_days || 0) <= 1)
      ).slice(0, 8),
    [actionPlan, executiveTower.priorities_today]
  );
  const decisionsRequired = Array.isArray(executiveTower.decisions_required)
    ? executiveTower.decisions_required
    : [];
  const amountAtStake = actionPlan.reduce(
    (sum, item) => sum + Number(item.amount_at_stake || item.target_amount || 0),
    0
  );
  const criticalActions = actionPlan.filter(
    (item) => String(item.priority || "").toLowerCase() === "critical"
  ).length;

  if (loading) {
    return (
      <div className="rounded-3xl border border-slate-100 bg-white p-8 shadow-soft text-sm text-slate-500">
        Chargement de la tour de contrôle IA...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <SectionTitle
        title="Tour de contrôle IA"
        subtitle="Vue unifiée des alertes, recommandations, historiques d'analyse, prévisions et scores clients."
      />

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {successMessage ? (
        <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {successMessage}
        </div>
      ) : null}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSyncAll}
          disabled={syncLoading}
          className="rounded-2xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {syncLoading ? "Synchronisation..." : "Synchroniser la couche IA"}
        </button>
      </div>

      <div className="rounded-3xl border border-violet-100 bg-violet-50 p-6 shadow-soft">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">
              Mission IA du jour
            </div>
            <div className="mt-2 text-2xl font-bold text-violet-950">
              {executiveTower.headline ||
                "Transformer les alertes, scores et prévisions en actions suivies."}
            </div>
            <div className="mt-3 max-w-4xl text-sm leading-7 text-violet-900">
              {executiveTower.management_rhythm?.daily ||
                "Revue de 15 minutes: encaissements promis, actions en retard, ruptures et soldes de trésorerie."}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSyncAll}
            disabled={syncLoading}
            className="rounded-2xl bg-violet-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {syncLoading ? "Actualisation..." : "Recalculer les priorités"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-5">
        <StatCard title="Actions aujourd'hui" value={prioritiesToday.length} />
        <StatCard title="Actions critiques" value={criticalActions} />
        <StatCard title="Montant en jeu" value={formatMoney(amountAtStake)} />
        <StatCard title="Alertes ouvertes" value={openAlertsCount} />
        <StatCard title="Prévisions" value={forecasts.length} subtitle={`Dernière prévision : ${latestForecastDate}`} />
      </div>

      <TableCard
        title={`Priorités à traiter aujourd'hui (${prioritiesToday.length})`}
        rows={prioritiesToday}
        getRowKey={(row, index) => row.id || index}
        emptyText="Aucune action due aujourd'hui"
        columns={[
          { key: "domain", label: "Domaine" },
          { key: "title", label: "Action" },
          {
            key: "priority",
            label: "Priorité",
            render: (row) => (
              <span
                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClass(
                  row.priority
                )}`}
              >
                {String(row.priority || "-").toUpperCase()}
              </span>
            )
          },
          { key: "owner_role", label: "Responsable" },
          {
            key: "deadline",
            label: "Échéance",
            render: (row) => formatDate(row.deadline)
          },
          {
            key: "target_amount",
            label: "Objectif",
            render: (row) => formatTarget(row)
          },
          { key: "first_step", label: "Première étape" },
          { key: "success_metric", label: "Résultat attendu" }
        ]}
      />

      <TableCard
        title={`Décisions de direction (${decisionsRequired.length})`}
        rows={decisionsRequired}
        getRowKey={(row, index) => row.action_id || row.alert_code || index}
        emptyText="Aucune décision bloquante"
        columns={[
          { key: "title", label: "Sujet" },
          { key: "decision", label: "Décision attendue" },
          {
            key: "deadline",
            label: "Échéance",
            render: (row) => formatDate(row.deadline)
          }
        ]}
      />

      <TableCard
        title={`Plan opérationnel complet (${actionPlan.length})`}
        rows={actionPlan.slice(0, 20)}
        getRowKey={(row, index) => row.id || index}
        emptyText="Aucun plan d'action disponible"
        columns={[
          { key: "domain", label: "Domaine" },
          { key: "title", label: "Action" },
          { key: "owner_role", label: "Responsable" },
          {
            key: "amount_at_stake",
            label: "Impact",
            render: (row) => formatMoney(row.amount_at_stake)
          },
          {
            key: "target_amount",
            label: "Objectif",
            render: (row) => formatTarget(row)
          },
          { key: "first_step", label: "Prochaine étape" }
        ]}
      />

      <TableCard
        title={`Alertes IA (${alerts.length})`}
        rows={alerts.slice(0, 20)}
        emptyText="Aucune alerte IA"
        columns={[
          { key: "title", label: "Alerte" },
          { key: "domain", label: "Domaine" },
          {
            key: "severity",
            label: "Sévérité",
            render: (row) => (
              <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClass(row.severity)}`}>
                {String(row.severity || "").toUpperCase()}
              </span>
            )
          },
          { key: "resolution_state", label: "État" },
          {
            key: "recommendation",
            label: "Action recommandée",
            render: (row) =>
              row.recommendation ||
              row.alert_payload?.recommendation ||
              row.practical_action?.action ||
              "-"
          },
          {
            key: "detected_at",
            label: "Détectée le",
            render: (row) => formatDateTime(row.detected_at)
          }
        ]}
      />

      <TableCard
        title={`Recommandations IA (${recommendations.length})`}
        rows={recommendations.slice(0, 20)}
        emptyText="Aucune recommandation IA"
        columns={[
          { key: "title", label: "Recommandation" },
          { key: "domain", label: "Domaine" },
          {
            key: "urgency",
            label: "Urgence",
            render: (row) => (
              <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getBadgeClass(row.urgency)}`}>
                {String(row.urgency || "").toUpperCase()}
              </span>
            )
          },
          { key: "decision_state", label: "Décision" },
          {
            key: "summary",
            label: "Résumé"
          },
          {
            key: "created_at",
            label: "Créée le",
            render: (row) => formatDateTime(row.created_at)
          }
        ]}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <TableCard
          title={`Historique IA (${history.length})`}
          rows={history.slice(0, 15)}
          emptyText="Aucun historique IA"
          columns={[
            { key: "request_text", label: "Question / demande" },
            { key: "target_domain", label: "Domaine" },
            { key: "status", label: "Statut" },
            {
              key: "started_at",
              label: "Démarré le",
              render: (row) => formatDateTime(row.started_at || row.created_at)
            }
          ]}
        />

        <TableCard
          title={`Prévisions (${forecasts.length})`}
          rows={forecasts.slice(0, 15)}
          emptyText="Aucune prévision IA"
          columns={[
            { key: "forecast_type", label: "Type" },
            { key: "forecast_domain", label: "Domaine" },
            {
              key: "projected_value",
              label: "Valeur projetée",
              render: (row) =>
                `${formatNumber(row.projected_value)} ${row.projected_unit || ""}`.trim()
            },
            { key: "scenario_label", label: "Scénario" },
            {
              key: "horizon_end",
              label: "Horizon",
              render: (row) => row.horizon_end || "-"
            }
          ]}
        />
      </div>

      <TableCard
        title={`Scores clients (${customerScores.length})`}
        rows={customerScores.slice(0, 20)}
        emptyText="Aucun score client disponible"
        columns={[
          { key: "business_name", label: "Client" },
          { key: "city", label: "Ville" },
          {
            key: "payment_risk_score",
            label: "Risque paiement",
            render: (row) => formatNumber(row.payment_risk_score)
          },
          {
            key: "strategic_value_score",
            label: "Valeur stratégique",
            render: (row) => formatNumber(row.strategic_value_score)
          },
          {
            key: "target_collection_amount",
            label: "À encaisser",
            render: (row) => formatMoney(row.target_collection_amount)
          },
          { key: "first_step", label: "Prochaine étape" },
          { key: "score_date", label: "Date score" }
        ]}
      />
    </div>
  );
}

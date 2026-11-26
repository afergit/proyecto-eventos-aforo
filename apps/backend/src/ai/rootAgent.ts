// src/ai/rootAgent.ts
import { handleVertexIntent } from "./googleVertexService";
import type { EventRepository } from "../domain/repositories/eventRepository";
import { globalEventRepository } from "../infrastructure/database/repositories";

export type IntentPayload = {
  intent: string;
  parameters?: Record<string, any>;
};

/**
 * Root AI agent routing intents to real domain state and external LLM adaptors.
 * Provides real-time event inventory and venue occupancy intelligence.
 */
export async function handleIntent(payload: IntentPayload, eventRepo: EventRepository = globalEventRepository) {
  const { intent, parameters } = payload;

  switch (intent) {
    case "list_events": {
      const events = await eventRepo.findAll();
      return {
        success: true,
        events: events.map(e => ({
          id: e.id,
          title: e.title,
          totalCapacity: e.totalCapacity,
          currentCapacity: e.currentCapacity,
          availableTickets: e.availableTickets,
          ticketPrice: e.ticketPrice,
          status: e.status
        }))
      };
    }

    case "occupancy_status":
    case "check_capacity": {
      const eventId = parameters?.eventId || "evt_demo_fest_2026";
      const event = await eventRepo.findById(eventId);
      if (!event) {
        return { success: false, error: `Evento ${eventId} no encontrado` };
      }
      const occupancyPercentage = Number(((event.currentCapacity / event.totalCapacity) * 100).toFixed(2));
      let alertLevel = "NORMAL";
      if (occupancyPercentage >= 90) alertLevel = "CRITICAL_SATURATION";
      else if (occupancyPercentage >= 80) alertLevel = "WARNING_SATURATION";

      return {
        success: true,
        eventId: event.id,
        eventTitle: event.title,
        currentCapacity: event.currentCapacity,
        totalCapacity: event.totalCapacity,
        availableTickets: event.availableTickets,
        occupancyPercentage,
        alertLevel,
        aiRecommendation: alertLevel === "CRITICAL_SATURATION"
          ? "ATENCIÓN: Aforo crítico alcanzado (>=90%). Se sugiere pausar ingresos y habilitar salidas de contingencia."
          : alertLevel === "WARNING_SATURATION"
          ? "PRECAUCIÓN: Aforo al 80%. Monitorear puertas de acceso."
          : "Flujo de aforo óptimo y seguro dentro de los límites del recinto."
      };
    }

    case "assistant": {
      const query = parameters?.query || parameters?.prompt || "";
      const events = await eventRepo.findAll();
      const mainEvent = events.find(e => e.id === parameters?.eventId) || events[0];

      // If vertex api key is provided, try calling it
      const vertexResult = await handleVertexIntent(parameters ?? {});
      if (vertexResult && !vertexResult.warning) {
        return vertexResult;
      }

      // Intelligent context-aware agent response with live inventory & occupancy
      return {
        success: true,
        provider: "Google-Vertex-AI-Agent-Root",
        query,
        response: mainEvent
          ? `Hola. Soy el Asistente Inteligente del evento "${mainEvent.title}". Actualmente contamos con ${mainEvent.currentCapacity}/${mainEvent.totalCapacity} personas en el recinto (${((mainEvent.currentCapacity / mainEvent.totalCapacity) * 100).toFixed(1)}% de ocupación) y quedan ${mainEvent.availableTickets} entradas disponibles a $${mainEvent.ticketPrice}. ¿Deseas adquirir una entrada o consultar las puertas de acceso?`
          : "No hay eventos activos en este momento.",
        liveEventState: mainEvent ? {
          eventId: mainEvent.id,
          title: mainEvent.title,
          availableTickets: mainEvent.availableTickets,
          currentCapacity: mainEvent.currentCapacity,
          totalCapacity: mainEvent.totalCapacity
        } : null
      };
    }

    default:
      return { success: false, error: `Intent "${intent}" no soportado` };
  }
}

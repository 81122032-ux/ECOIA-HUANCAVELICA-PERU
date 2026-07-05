import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Initialize Gemini API
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
} else {
  console.warn("GEMINI_API_KEY is not defined. AI features will run with fallback responses.");
}

// In-memory reports simulation so they persist within the server process
const reports = [
  {
    id: "rep-1",
    type: "Acumulación de basura",
    description: "Calle Arequipa, frente al Mercado Central. Hay gran cantidad de bolsas de plástico acumuladas.",
    location: "Calle Arequipa, Huancavelica",
    status: "En Proceso",
    timestamp: "Hace 2 horas",
    image: "https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&q=80&w=400"
  },
  {
    id: "rep-2",
    type: "Punto limpio lleno",
    description: "Plaza de Armas - Módulo 2. El contenedor de botellas plásticas está totalmente lleno.",
    location: "Plaza de Armas, Huancavelica",
    status: "Resuelto",
    timestamp: "Ayer, 15:30",
    image: "https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?auto=format&fit=crop&q=80&w=400"
  },
  {
    id: "rep-3",
    type: "Falta de recolección",
    description: "Av. Manchego Muñoz - Cuadra 5. El camión recolector no pasó a la hora habitual.",
    location: "Av. Manchego Muñoz Cuadra 5, Huancavelica",
    status: "Pendiente",
    timestamp: "12 May, 2024",
    image: null
  }
];

// API Route: Get reports
app.get("/api/reports", (req, res) => {
  res.json(reports);
});

// API Route: Create report
app.post("/api/reports", (req, res) => {
  const { type, description, location, image } = req.body;
  const newReport = {
    id: `rep-${Date.now()}`,
    type: type || "Acumulación de basura",
    description: description || "",
    location: location || "Huancavelica, Perú",
    status: "Pendiente",
    timestamp: "Justo ahora",
    image: image || null
  };
  reports.unshift(newReport);
  res.status(201).json(newReport);
});

// API Route: AI Assistant Chat
app.post("/api/chat", async (req, res) => {
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Message is required." });
  }

  if (!ai) {
    // Fallback response if GEMINI_API_KEY is not available
    const lowercaseMsg = message.toLowerCase();
    let response = "¡Hola! Soy tu asistente EcoHuancavelica AI. Actualmente estoy funcionando en modo de demostración. ";
    if (lowercaseMsg.includes("plástico") || lowercaseMsg.includes("reciclar")) {
      response += "En Huancavelica puedes reciclar botellas de plástico en el Punto Limpio de la Plaza de Armas (contenedor azul) o en Jr. Victoria.";
    } else if (lowercaseMsg.includes("camión") || lowercaseMsg.includes("horario")) {
      response += "El camión recolector pasa por San Cristóbal y el centro de Huancavelica los días Lunes, Miércoles y Viernes de 07:00 AM a 09:00 AM para residuos orgánicos.";
    } else {
      response += "¿Tienes alguna consulta sobre puntos limpios, compostaje de altura o cómo reportar incidentes de basura en nuestra ciudad?";
    }
    return res.json({ response });
  }

  try {
    const systemInstruction = `
Eres EcoHuancavelica AI, el asistente ambiental inteligente de la Gerencia de Gestión Ambiental de la Municipalidad Provincial de Huancavelica, Perú.
Tu misión es educar, guiar e incentivar a los ciudadanos en el reciclaje, el compostaje de altura, y el cuidado ecológico de Huancavelica (3,600 msnm, clima frío).

Información clave sobre Huancavelica:
1. Puntos Limpios / Ecopuntos activos:
   - Punto Limpio Plaza de Armas: Recibe Papel, Vidrio, Plástico (Contenedor azul). Horario: 08:00 - 18:00.
   - Centro de Compostaje Santa Ana (Av. Centenario S/N): Procesa residuos orgánicos de los mercados y hogares. Horario: 07:00 - 15:00.
   - Ecopunto San Cristóbal (Jr. Huallaga Cuadra 4): Recibe Metal y Electrónicos. Horario: 09:00 - 19:00.
2. Rutas y Horarios de Recolección (por zonas):
   - Barrio de San Cristóbal (Sector 3): Lunes, Miércoles y Viernes, de 07:00 AM a 09:00 AM (Orgánicos y Plásticos).
   - Barrio de Santa Ana y Yananaco: Martes, Jueves y Sábados, de 07:00 AM a 09:00 AM (Reciclables y No aprovechables).
3. Compostaje de Altura:
   - En el clima frío de Huancavelica, el compostaje tarda más debido a las bajas temperaturas.
   - Recomendaciones: Cubrir la compostera con mantas o paja seca, colocarla al sol, mantener un equilibrio de secos (paja, cartón) y húmedos (restos de cocina), y picar los residuos en trozos pequeños para acelerar la descomposición.
4. Río Ichu:
   - El principal río que cruza nuestra ciudad. Hay campañas especiales de limpieza comunal (como la limpieza del Río Ichu) para proteger sus aguas de la contaminación.

Instrucciones para responder:
- Responde siempre en español con un tono amable, motivador, cívico y cercano.
- Sé breve y estructurado en tus respuestas. Usa viñetas y negritas para facilitar la lectura.
- Si te preguntan sobre puntos limpios, recolección, compostaje o el Río Ichu, dales datos específicos de Huancavelica.
- Menciona que pueden usar la pestaña "Reportes" para registrar problemas de basura acumulada directamente a la municipalidad.
`;

    // Process chat request with Gemini API
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: message,
      config: {
        systemInstruction: systemInstruction,
        temperature: 0.7,
      },
    });

    const reply = response.text || "Lo siento, no pude procesar tu solicitud en este momento. Por favor, intenta de nuevo.";
    res.json({ response: reply });
  } catch (error: any) {
    console.error("Gemini API Error:", error);
    res.status(500).json({ error: "Failed to communicate with AI.", details: error.message });
  }
});

// Vite server integrations
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

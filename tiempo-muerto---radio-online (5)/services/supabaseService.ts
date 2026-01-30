
import { createClient } from '@supabase/supabase-js';
import { ChatMessage, Advertisement } from '../types';

// Credenciales proporcionadas por el usuario
const SUPABASE_URL = 'https://kalnpagaxknpvqxkgknt.supabase.co'; 
const SUPABASE_ANON_KEY = 'sb_publishable_ruVj7jz2hVKauMGJwrykew_fmVUQajz'; 

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export const saveChatMessage = async (userName: string, message: string, imageUrl: string[] | null = null, isNews: boolean = false) => {
  const { data, error } = await supabase
    .from('chat_messages')
    .insert([{ user_name: userName, message, image_url: imageUrl || [], is_news: isNews, status: 'visible' }])
    .select();
  if (error) throw error;
  return data[0];
};

export const getChatHistory = async () => {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return [];
  return (data || []).reverse().map(m => ({
    id: m.id,
    user: m.user_name,
    text: m.message,
    images: m.image_url || [],
    isNews: m.is_news,
    timestamp: new Date(m.created_at),
    status: m.status
  })) as ChatMessage[];
};

export const subscribeToChat = (callback: (payload: any) => void) => {
  return supabase.channel('chat').on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages' }, callback).subscribe();
};

export const updateChatMessageStatus = async (messageId: number, newStatus: 'visible' | 'hidden' | 'deleted') => {
  await supabase.from('chat_messages').update({ status: newStatus }).eq('id', messageId);
};

export const registerContribution = async (userName: string, itemType: string, amount: number) => {
  await supabase.from('contributions').insert([{ user_name: userName, item_type: itemType, amount }]);
};

// --- NUEVA FUNCIÓN PARA EL MATE ---
export const logMateAction = async (userName: string) => {
  // 1. Incrementamos el contador global
  await incrementGlobalMates();
  
  // 2. Registramos la acción en contribuciones (con monto 0) para que salga en el Ticker
  await supabase.from('contributions').insert([{ 
    user_name: userName, 
    item_type: 'Mate Virtual', // Identificador especial para el Ticker
    amount: 0 
  }]);
};

export const getRecentContributions = async () => {
  const { data } = await supabase.from('contributions').select('*').order('created_at', { ascending: false }).limit(10);
  return data || [];
};

export const subscribeToContributions = (callback: (payload: any) => void) => {
  return supabase.channel('contributions').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'contributions' }, (p) => callback(p.new)).subscribe();
};

export const sendRadioGreeting = async (userName: string, location: string, message: string) => {
  await supabase.from('radio_greetings').insert([{ user_name: userName, location, message }]);
};

export const getGreetingsHistory = async () => {
  const { data } = await supabase.from('radio_greetings').select('*').order('created_at', { ascending: false }).limit(10);
  return data || [];
};

export const subscribeToGreetings = (callback: (payload: any) => void) => {
  return supabase.channel('greetings').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'radio_greetings' }, (p) => callback(p.new)).subscribe();
};

export const getGlobalMates = async () => {
  const { data } = await supabase.from('global_stats').select('counter_value').eq('id', 'mates_cebados').maybeSingle();
  return data?.counter_value || 0;
};

export const incrementGlobalMates = async () => {
  const current = await getGlobalMates();
  await supabase.from('global_stats').update({ counter_value: current + 1, updated_at: new Date() }).eq('id', 'mates_cebados');
};

export const subscribeToGlobalStats = (callback: (val: number) => void) => {
  return supabase.channel('stats').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'global_stats' }, (p) => callback(p.new.counter_value)).subscribe();
};

export const submitPodcastProposal = async (proposal: any) => {
  const { image, ...dbData } = proposal; 
  await supabase.from('podcast_proposals').insert([dbData]);
};

export const submitCitizenReport = async (name: string, title: string, description: string, images: string[]) => {
  const content = `[REPORTE CIUDADANO]\nTITULO: ${title}\nREPORTE: ${description}`;
  await supabase.from('chat_messages').insert([{ 
    user_name: name, 
    message: content, 
    image_url: images, 
    is_news: true, 
    status: 'hidden' 
  }]);
};

export const logSongRequest = async (song: string, notes: string, mode: string) => {
  await supabase.from('song_requests').insert([{ song_title: song, notes: notes, submission_mode: mode, status: 'pending' }]);
};

// --- GESTIÓN DE PUBLICIDAD DINÁMICA ---

export const submitAdvertisement = async (adData: any, slot: string = 'top') => {
  const now = new Date();
  const expiresAt = new Date(now.setDate(now.getDate() + parseInt(adData.duration_days)));
  
  const { data, error } = await supabase.from('advertisements').insert([{
    slot: slot,
    title: adData.title,
    subtitle: adData.subtitle,
    icon_key: adData.icon_key,
    image_url: adData.image_url,
    target_url: adData.target_url,
    owner_email: adData.owner_email,
    duration_days: adData.duration_days,
    status: 'active', 
    expires_at: expiresAt
  }]);
  
  if (error) throw error;
  return data;
};

// CAMBIO: Ahora devuelve un array de anuncios activos para ese slot (limitado a 3)
export const getActiveAdvertisements = async (slot: string = 'top'): Promise<Advertisement[]> => {
  const nowISO = new Date().toISOString();
  
  const { data, error } = await supabase
    .from('advertisements')
    .select('*')
    .eq('slot', slot)
    .eq('status', 'active')
    .gt('expires_at', nowISO)
    .order('created_at', { ascending: false })
    .limit(3); // Traemos hasta 3 anuncios para llenar los huecos

  if (error || !data) return [];
  return data as Advertisement[];
};

// --- GESTIÓN DE NOTICIAS DE ÚLTIMO MOMENTO (TICKER) ---

export const getTickerNews = async () => {
  // Obtenemos noticias activas de las últimas 24hs
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  
  const { data, error } = await supabase
    .from('ticker_news')
    .select('*')
    .eq('active', true)
    .gt('created_at', yesterday.toISOString())
    .order('created_at', { ascending: false });

  if (error) return [];
  return data || [];
};

export const addTickerNews = async (content: string) => {
  await supabase.from('ticker_news').insert([{ content, active: true }]);
};

export const deleteTickerNews = async (id: number) => {
  await supabase.from('ticker_news').update({ active: false }).eq('id', id);
};

export const subscribeToTickerNews = (callback: (payload: any) => void) => {
  return supabase.channel('ticker').on('postgres_changes', { event: '*', schema: 'public', table: 'ticker_news' }, callback).subscribe();
};

// --- ACTIVIDAD COMUNITARIA UNIFICADA (NUEVO) ---

export interface CommunityActivity {
  id: string;
  type: 'contribution' | 'greeting' | 'request' | 'report';
  user: string;
  detail: string;
  subDetail?: string; 
  timestamp: Date;
}

export const getRecentCommunityActivity = async (): Promise<CommunityActivity[]> => {
  const [contributions, greetings, requests, reports] = await Promise.all([
    supabase.from('contributions').select('*').order('created_at', { ascending: false }).limit(5),
    supabase.from('radio_greetings').select('*').order('created_at', { ascending: false }).limit(5),
    supabase.from('song_requests').select('*').order('created_at', { ascending: false }).limit(5),
    supabase.from('chat_messages').select('*').eq('is_news', true).eq('status', 'visible').order('created_at', { ascending: false }).limit(5)
  ]);

  const activities: CommunityActivity[] = [];

  contributions.data?.forEach((c: any) => {
    activities.push({
      id: `c_${c.id}`,
      type: 'contribution',
      user: c.user_name,
      detail: c.item_type,
      timestamp: new Date(c.created_at)
    });
  });

  greetings.data?.forEach((g: any) => {
    activities.push({
      id: `g_${g.id}`,
      type: 'greeting',
      user: g.user_name,
      detail: g.message,
      subDetail: g.location,
      timestamp: new Date(g.created_at)
    });
  });

  requests.data?.forEach((r: any) => {
    activities.push({
      id: `r_${r.id}`,
      type: 'request',
      user: 'Oyente', 
      detail: r.song_title,
      subDetail: r.notes,
      timestamp: new Date(r.created_at)
    });
  });

  reports.data?.forEach((r: any) => {
    const titleMatch = r.message.match(/TITULO: (.*?)(\n|$)/);
    const title = titleMatch ? titleMatch[1] : 'Noticia Vecinal';
    activities.push({
      id: `n_${r.id}`,
      type: 'report',
      user: r.user_name,
      detail: title,
      subDetail: 'Reporte Ciudadano',
      timestamp: new Date(r.created_at)
    });
  });

  return activities.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 15);
};

export const subscribeToCommunityActivity = (callback: (activity: CommunityActivity) => void) => {
  const sub = supabase.channel('community_feed')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'contributions' }, (payload) => {
      callback({
        id: `c_${payload.new.id}`,
        type: 'contribution',
        user: payload.new.user_name,
        detail: payload.new.item_type,
        timestamp: new Date(payload.new.created_at)
      });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'radio_greetings' }, (payload) => {
      callback({
        id: `g_${payload.new.id}`,
        type: 'greeting',
        user: payload.new.user_name,
        detail: payload.new.message,
        subDetail: payload.new.location,
        timestamp: new Date(payload.new.created_at)
      });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'song_requests' }, (payload) => {
      callback({
        id: `r_${payload.new.id}`,
        type: 'request',
        user: 'Oyente', 
        detail: payload.new.song_title,
        subDetail: payload.new.notes,
        timestamp: new Date(payload.new.created_at)
      });
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages' }, (payload) => {
       if (payload.new.is_news && payload.new.status === 'visible') {
         const titleMatch = payload.new.message.match(/TITULO: (.*?)(\n|$)/);
         const title = titleMatch ? titleMatch[1] : 'Noticia Vecinal';
         callback({
           id: `n_${payload.new.id}`,
           type: 'report',
           user: payload.new.user_name,
           detail: title,
           subDetail: 'Reporte Ciudadano',
           timestamp: new Date(payload.new.created_at)
         });
       }
    })
    .subscribe();
    
  return sub;
};

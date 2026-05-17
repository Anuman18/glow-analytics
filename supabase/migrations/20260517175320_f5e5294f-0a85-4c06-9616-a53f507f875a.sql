CREATE TABLE public.chat_history (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  text TEXT NOT NULL,
  emotion TEXT NOT NULL,
  confidence NUMERIC NOT NULL,
  risk NUMERIC NOT NULL,
  stress NUMERIC NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.chat_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.chat_history FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own insert" ON public.chat_history FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own delete" ON public.chat_history FOR DELETE USING (auth.uid() = user_id);
CREATE INDEX chat_history_user_created_idx ON public.chat_history(user_id, created_at DESC);
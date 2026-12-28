-- Create pricing_plans table so membership pricing & GST are controlled from backend
CREATE TABLE IF NOT EXISTS public.pricing_plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    credits INTEGER NOT NULL,
    price TEXT NOT NULL,
    original_price TEXT,
    savings TEXT,
    gst_text TEXT NOT NULL,
    gst_val TEXT NOT NULL,
    amount_val TEXT NOT NULL,
    final_price TEXT NOT NULL,
    per_session_text TEXT NOT NULL,
    ideal_for TEXT NOT NULL,
    bullet_points JSONB NOT NULL DEFAULT '[]'::jsonb,
    badge TEXT,
    ribbon TEXT,
    category TEXT NOT NULL CHECK (category IN ('individual', 'couple')),
    is_highlighted BOOLEAN NOT NULL DEFAULT false,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pricing_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read of active pricing_plans" ON public.pricing_plans;
CREATE POLICY "Allow public read of active pricing_plans"
ON public.pricing_plans
FOR SELECT
TO anon, authenticated
USING (is_active = true);

INSERT INTO public.pricing_plans (
    id, name, credits, price, original_price, savings, gst_text, gst_val, amount_val, final_price,
    per_session_text, ideal_for, bullet_points, badge, ribbon, category, is_highlighted, sort_order
) VALUES
(
    'plan-ind-2', '8-SESSION PACK', 8, '₹9,800', '₹11,992', 'Save ₹2,192 · 18% off',
    '₹9,800 + 5% GST', '₹490', '₹9,800', '₹10,290', '₹1,225 / session',
    'For consistent weekly workout routines',
    '["Founding 100 exclusive offer (₹9,800)","Save ₹2,192 vs single sessions","Dedicated weekly coach tracking","Priority slot reservation"]'::jsonb,
    'LAUNCH OFFER', 'FOUNDING 100', 'individual', true, 1
),
(
    'plan-ind-1', 'SINGLE SESSION', 1, '₹1,499', NULL, 'Standard rate',
    '₹1,499 + 5% GST', '₹75', '₹1,499', '₹1,574', '1 session / 60 min',
    'For exploring private fitness at your doorstep',
    '["1-on-1 Certified Coach at home","All workout gear provided","Customised workout plan","Zero gym commute"]'::jsonb,
    NULL, NULL, 'individual', false, 2
),
(
    'plan-ind-3', '16-SESSION PACK', 16, '₹18,000', '₹23,984', 'Save ₹5,984 · 25% off',
    '₹18,000 + 5% GST', '₹900', '₹18,000', '₹18,900', '₹1,125 / session',
    'For structured 2-month body transformation',
    '["Save ₹5,984 vs single sessions","Monthly body composition check","Flexible rescheduling window","Priority trainer matching"]'::jsonb,
    'MOST POPULAR', NULL, 'individual', false, 3
),
(
    'plan-ind-4', '32-SESSION PACK', 32, '₹34,400', '₹47,968', 'Save ₹13,568 · 28% off',
    '₹34,400 + 5% GST', '₹1,720', '₹34,400', '₹36,120', '₹1,075 / session',
    'For serious long-term lifestyle transformation',
    '["Lowest per-session rate (₹1,075)","Save ₹13,568 across 32 workouts","Dedicated premier coach","Full wellness progress tracking"]'::jsonb,
    'BEST VALUE', NULL, 'individual', false, 4
),
(
    'plan-ind-addon-buddy', 'WORKOUT BUDDY', 1, '₹499', NULL, 'Bring a friend',
    '₹499 + 5% GST', '₹25', '₹499', '₹524', 'per session add-on',
    'Bring a partner or friend to your solo session',
    '["Shared 60-min workout at same venue","Train together with 1 private coach","Valid as an add-on per session"]'::jsonb,
    'OPTIONAL ADD-ON', NULL, 'individual', false, 5
),
(
    'plan-cpl-1', 'COUPLE SINGLE', 1, '₹1,899', NULL, '2-person session',
    '₹1,899 + 5% GST', '₹95', '₹1,899', '₹1,994', '₹950 / person',
    'Partner workout at home for two',
    '["2-person guided session at home","Synchronized training program","All equipment for 2 included","Great for couples or friends"]'::jsonb,
    NULL, NULL, 'couple', false, 6
),
(
    'plan-cpl-2', 'COUPLE 8-PACK', 8, '₹13,000', '₹15,192', 'Save ₹2,192 · 14% off',
    '₹13,000 + 5% GST', '₹650', '₹13,000', '₹13,650', '₹1,625 / session',
    'Consistent partner fitness routine',
    '["Save ₹2,192 vs single couple sessions","Dual progress & form tracking","Flexible couple scheduling","Priority coach allocation"]'::jsonb,
    'POPULAR', NULL, 'couple', true, 7
),
(
    'plan-cpl-3', 'COUPLE 16-PACK', 16, '₹24,400', '₹30,384', 'Save ₹5,984 · 20% off',
    '₹24,400 + 5% GST', '₹1,220', '₹24,400', '₹25,620', '₹1,525 / session',
    '2-month partner transformation program',
    '["Save ₹5,984 across 16 sessions","Customised dual fitness goals","Priority coach rescheduling","Bi-weekly wellness check-ins"]'::jsonb,
    NULL, NULL, 'couple', false, 8
),
(
    'plan-cpl-4', 'COUPLE 32-PACK', 32, '₹47,200', '₹60,768', 'Save ₹13,568 · 22% off',
    '₹47,200 + 5% GST', '₹2,360', '₹47,200', '₹49,560', '₹1,475 / session',
    'Long-term joint transformation routine',
    '["Lowest couple rate (₹1,475 / session)","Save ₹13,568 across 32 workouts","Dedicated premier couple trainer","Full lifestyle consistency"]'::jsonb,
    'BEST VALUE', NULL, 'couple', false, 9
)
ON CONFLICT (id) DO NOTHING;


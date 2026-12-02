-- Replace mistakenly seeded plan-ind-trial with plan-ind-addon-buddy (WORKOUT BUDDY)
DELETE FROM public.pricing_plans WHERE id = 'plan-ind-trial';

INSERT INTO public.pricing_plans (
    id, name, credits, price, original_price, savings, gst_text, gst_val, amount_val, final_price,
    per_session_text, ideal_for, bullet_points, badge, ribbon, category, is_highlighted, sort_order
) VALUES (
    'plan-ind-addon-buddy', 'WORKOUT BUDDY', 1, '₹499', NULL, 'Bring a friend',
    '₹499 + 5% GST', '₹25', '₹499', '₹524', 'per session add-on',
    'Bring a partner or friend to your solo session',
    '["Shared 60-min workout at same venue","Train together with 1 private coach","Valid as an add-on per session"]'::jsonb,
    'OPTIONAL ADD-ON', NULL, 'individual', false, 5
) ON CONFLICT (id) DO NOTHING;


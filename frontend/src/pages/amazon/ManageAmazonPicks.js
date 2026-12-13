import { useCallback, useEffect, useState } from "react";
import {
    Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions,
    DialogContent, DialogTitle, Divider, FormControlLabel, Grid, IconButton,
    Paper, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow,
    TextField, Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import LocalMallIcon from "@mui/icons-material/LocalMall";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RefreshIcon from "@mui/icons-material/Refresh";
import UploadIcon from "@mui/icons-material/Upload";
import { toast } from "react-toastify";
import useApi from "../../hooks/APIHandler";

const EMPTY_FORM = {
    id: null,
    asin: "",
    slug: "",
    title: "",
    brand: "",
    description: "",
    bullets: "",
    specs: "",
    category: "",
    image: "",
    gallery: "",
    price: "",
    currency: "USD",
    rating: "",
    review_count: "",
    is_active: true,
};

function specsToText(specs) {
    return Object.entries(specs || {}).map(([key, value]) => `${key}: ${value}`).join("\n");
}

function textToSpecs(text) {
    const specs = {};
    for (const line of String(text || "").split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const index = trimmed.indexOf(":");
        if (index <= 0) continue;
        const key = trimmed.slice(0, index).trim();
        const value = trimmed.slice(index + 1).trim();
        if (key && value) specs[key] = value;
    }
    return specs;
}

function rowToForm(pick) {
    return {
        ...EMPTY_FORM,
        ...pick,
        bullets: (pick.bullets || []).join("\n"),
        specs: specsToText(pick.specs),
        gallery: (pick.gallery || []).join("\n"),
        price: pick.price ?? "",
        rating: pick.rating ?? "",
        review_count: pick.review_count ?? "",
    };
}

export default function ManageAmazonPicks() {
    const { callApi } = useApi();
    const [picks, setPicks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [dialogOpen, setDialogOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [fetching, setFetching] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [amazonUrl, setAmazonUrl] = useState("");
    const [refreshing, setRefreshing] = useState(null);

    const loadPicks = useCallback(async () => {
        setLoading(true);
        const res = await callApi({ url: "store/admin/amazon-picks/", rawError: true });
        if (res?.status === 200) {
            setPicks(res.data.data?.picks || []);
            setLoadError("");
        } else {
            setLoadError(res?.data?.message || "Could not load Amazon picks.");
        }
        setLoading(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => { loadPicks(); }, [loadPicks]);

    const openCreate = () => {
        setForm(EMPTY_FORM);
        setAmazonUrl("");
        setDialogOpen(true);
    };

    const openEdit = (pick) => {
        setForm(rowToForm(pick));
        setAmazonUrl(pick.source_url || pick.asin || "");
        setDialogOpen(true);
    };

    const setField = (field) => (event) => {
        const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
        setForm((current) => ({ ...current, [field]: value }));
    };

    const fetchFromAmazon = async () => {
        if (!amazonUrl.trim()) {
            toast.error("Paste an Amazon product URL or ASIN first");
            return;
        }
        setFetching(true);
        const res = await callApi({
            url: "store/admin/amazon-picks/fetch/",
            method: "POST",
            body: { url: amazonUrl.trim() },
            rawError: true,
        });
        setFetching(false);
        if (res?.status !== 200) {
            toast.error(res?.data?.message || "Could not fetch that Amazon product");
            return;
        }
        const { preview, existing_id: existingId, existing_slug: existingSlug } = res.data.data;
        setForm((current) => ({
            ...current,
            ...EMPTY_FORM,
            ...preview,
            id: existingId || null,
            // Refresh fetch previews do not carry a slug; keeping the row's
            // existing slug avoids silently rewriting a curated detail URL.
            slug: existingSlug || "",
            bullets: (preview.bullets || []).join("\n"),
            specs: specsToText(preview.specs),
            gallery: (preview.gallery || []).join("\n"),
            price: preview.price ?? "",
            rating: preview.rating ?? "",
            review_count: preview.review_count ?? "",
        }));
        toast.success(existingId
            ? "Fetched — this ASIN is already on the shelf, so saving will update it"
            : "Product fetched from Amazon");
    };

    const uploadImage = async (file) => {
        if (!file) return;
        setUploading(true);
        const body = new FormData();
        body.append("image", file);
        const res = await callApi({
            url: "uploads/", method: "POST", body,
            header: { "Content-Type": "multipart/form-data" }, rawError: true, silent: true,
        });
        setUploading(false);
        const url = res?.data?.urls?.[0];
        if (url) setForm((current) => ({ ...current, image: url }));
        else toast.error("Upload failed — try again");
    };

    const save = async () => {
        setSaving(true);
        const payload = {
            asin: form.asin,
            title: form.title,
            brand: form.brand,
            slug: form.slug,
            description: form.description,
            bullets: form.bullets.split("\n").map((line) => line.trim()).filter(Boolean),
            specs: textToSpecs(form.specs),
            category: form.category,
            image: form.image,
            gallery: form.gallery.split(/[\n,]+/).map((url) => url.trim()).filter(Boolean),
            price: form.price === "" ? null : form.price,
            currency: form.currency || "USD",
            rating: form.rating === "" ? null : form.rating,
            review_count: form.review_count === "" ? null : form.review_count,
            is_active: form.is_active,
        };
        const res = form.id
            ? await callApi({ url: `store/admin/amazon-picks/${form.id}/`, method: "PATCH", body: payload, rawError: true })
            : await callApi({ url: "store/admin/amazon-picks/", method: "POST", body: payload, rawError: true });
        setSaving(false);
        if (res?.status === 200 || res?.status === 201) {
            toast.success(form.id ? "Amazon pick updated" : "Amazon pick created");
            setDialogOpen(false);
            loadPicks();
        } else if (res?.data?.field_errors) {
            const first = Object.values(res.data.field_errors).flat()[0];
            toast.error(first || "Please fix the highlighted fields");
        } else {
            toast.error(res?.data?.message || "Could not save the pick");
        }
    };

    const remove = async (pick) => {
        if (!window.confirm(`Delete "${pick.title}" from the shelf?`)) return;
        const res = await callApi({ url: `store/admin/amazon-picks/${pick.id}/`, method: "DELETE", rawError: true });
        if (res?.status === 200) {
            toast.success("Pick deleted");
            loadPicks();
        } else {
            toast.error(res?.data?.message || "Could not delete the pick");
        }
    };

    const refresh = async (pick) => {
        setRefreshing(pick.id);
        const res = await callApi({
            url: `store/admin/amazon-picks/${pick.id}/refresh/`,
            method: "POST",
            rawError: true,
        });
        setRefreshing(null);
        if (res?.status === 200) {
            toast.success("Facts and images refreshed from Amazon");
            loadPicks();
        } else {
            toast.error(res?.data?.message || "Could not refresh from Amazon");
        }
    };

    const move = async (index, direction) => {
        const next = [...picks];
        const swapWith = index + direction;
        if (swapWith < 0 || swapWith >= next.length) return;
        [next[index], next[swapWith]] = [next[swapWith], next[index]];
        setPicks(next);
        const res = await callApi({
            url: "store/admin/amazon-picks/reorder/", method: "POST",
            body: { order: next.map((pick) => pick.id) }, rawError: true,
        });
        if (res?.status === 200) setPicks(res.data.data || next);
        else { toast.error("Could not reorder — reloading"); loadPicks(); }
    };

    return (
        <Box>
            <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
                <Stack direction="row" spacing={1} alignItems="center">
                    <LocalMallIcon color="primary" />
                    <Typography variant="h5" fontWeight={800}>Amazon Picks</Typography>
                </Stack>
                <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>Add Pick</Button>
            </Stack>

            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Products on <strong>/amazon</strong>. Paste an Amazon URL or ASIN to pull the
                title, photos and specifications, then edit anything before saving. Every
                outbound link is rebuilt with tag <strong>fabrything-20</strong>.
            </Typography>

            {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

            <Paper>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Order</TableCell>
                            <TableCell>Image</TableCell>
                            <TableCell>Product</TableCell>
                            <TableCell>Price</TableCell>
                            <TableCell>Rating</TableCell>
                            <TableCell>Status</TableCell>
                            <TableCell align="right">Actions</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {loading && (
                            <TableRow><TableCell colSpan={7} align="center"><CircularProgress size={24} sx={{ my: 2 }} /></TableCell></TableRow>
                        )}
                        {!loading && picks.length === 0 && !loadError && (
                            <TableRow><TableCell colSpan={7} align="center">
                                <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                                    No picks yet — add one with an Amazon URL.
                                </Typography>
                            </TableCell></TableRow>
                        )}
                        {picks.map((pick, index) => (
                            <TableRow key={pick.id}>
                                <TableCell>
                                    <Stack direction="row" alignItems="center">
                                        <IconButton size="small" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Move up">
                                            <ArrowUpwardIcon fontSize="small" />
                                        </IconButton>
                                        <IconButton size="small" disabled={index === picks.length - 1} onClick={() => move(index, 1)} aria-label="Move down">
                                            <ArrowDownwardIcon fontSize="small" />
                                        </IconButton>
                                    </Stack>
                                </TableCell>
                                <TableCell>
                                    <Box
                                        component="img"
                                        src={pick.image}
                                        alt=""
                                        sx={{ width: 56, height: 56, objectFit: "contain", bgcolor: "grey.50", borderRadius: 1, p: 0.5 }}
                                    />
                                </TableCell>
                                <TableCell>
                                    <Typography variant="body2" fontWeight={700}>{pick.title}</Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        {pick.asin} · {pick.brand || "no brand"} · /amazon/{pick.slug}
                                    </Typography>
                                </TableCell>
                                <TableCell>{pick.price ? `$${Number(pick.price).toFixed(2)}` : "—"}</TableCell>
                                <TableCell>
                                    {pick.rating ? `${Number(pick.rating).toFixed(1)}★` : "—"}
                                    {pick.review_count ? (
                                        <Typography variant="caption" color="text.secondary" display="block">
                                            {pick.review_count.toLocaleString()} reviews
                                        </Typography>
                                    ) : null}
                                </TableCell>
                                <TableCell>
                                    <Chip
                                        size="small"
                                        label={pick.is_active ? "Live" : "Hidden"}
                                        color={pick.is_active ? "success" : "default"}
                                        variant={pick.is_active ? "filled" : "outlined"}
                                    />
                                </TableCell>
                                <TableCell align="right">
                                    <IconButton size="small" component="a" href={pick.detail_path || `/amazon/${pick.slug}`} target="_blank" rel="noopener" aria-label="View on storefront">
                                        <OpenInNewIcon fontSize="small" />
                                    </IconButton>
                                    <IconButton size="small" onClick={() => refresh(pick)} disabled={refreshing === pick.id} aria-label="Refresh from Amazon">
                                        <RefreshIcon fontSize="small" />
                                    </IconButton>
                                    <IconButton size="small" onClick={() => openEdit(pick)} aria-label="Edit">
                                        <EditIcon fontSize="small" />
                                    </IconButton>
                                    <IconButton size="small" color="error" onClick={() => remove(pick)} aria-label="Delete">
                                        <DeleteIcon fontSize="small" />
                                    </IconButton>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Paper>

            <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle>{form.id ? "Edit Amazon Pick" : "Add Amazon Pick"}</DialogTitle>
                <DialogContent dividers>
                    <Paper variant="outlined" sx={{ p: 2, mb: 2.5, bgcolor: "action.hover" }}>
                        <Typography variant="subtitle2" fontWeight={800} gutterBottom>Fetch from Amazon</Typography>
                        <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                            <TextField
                                fullWidth
                                size="small"
                                label="Amazon product URL or ASIN"
                                placeholder="https://www.amazon.com/dp/B0…"
                                value={amazonUrl}
                                onChange={(event) => setAmazonUrl(event.target.value)}
                            />
                            <Button
                                variant="outlined"
                                onClick={fetchFromAmazon}
                                disabled={fetching}
                                sx={{ flexShrink: 0, minWidth: 150 }}
                            >
                                {fetching ? "Fetching…" : "Fetch details"}
                            </Button>
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                            Amazon sometimes shows a bot check to the server; try again if the fetch fails.
                            Images are re-hosted on save.
                        </Typography>
                    </Paper>

                    <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                            <TextField fullWidth required label="ASIN" value={form.asin} onChange={setField("asin")} />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                            <TextField fullWidth label="Slug (optional)" value={form.slug} onChange={setField("slug")} helperText="Leave blank to generate from the title" />
                        </Grid>
                        <Grid item xs={12}>
                            <TextField fullWidth required label="Title" value={form.title} onChange={setField("title")} />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                            <TextField fullWidth label="Brand" value={form.brand} onChange={setField("brand")} />
                        </Grid>
                        <Grid item xs={12} sm={4}>
                            <TextField fullWidth label="Category / breadcrumb" value={form.category} onChange={setField("category")} />
                        </Grid>
                        <Grid item xs={12} sm={2}>
                            <TextField fullWidth label="Price" value={form.price} onChange={setField("price")} placeholder="39.99" />
                        </Grid>
                        <Grid item xs={12} sm={2}>
                            <TextField fullWidth label="Currency" value={form.currency} onChange={setField("currency")} />
                        </Grid>
                        <Grid item xs={6} sm={3}>
                            <TextField fullWidth label="Rating" value={form.rating} onChange={setField("rating")} placeholder="4.2" />
                        </Grid>
                        <Grid item xs={6} sm={3}>
                            <TextField fullWidth label="Review count" value={form.review_count} onChange={setField("review_count")} placeholder="28" />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                            <FormControlLabel
                                control={<Switch checked={form.is_active} onChange={setField("is_active")} />}
                                label="Show on the storefront"
                            />
                        </Grid>
                        <Grid item xs={12}>
                            <TextField
                                fullWidth multiline minRows={3}
                                label="Description"
                                value={form.description}
                                onChange={setField("description")}
                            />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                            <TextField
                                fullWidth multiline minRows={5}
                                label="Feature bullets (one per line)"
                                value={form.bullets}
                                onChange={setField("bullets")}
                            />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                            <TextField
                                fullWidth multiline minRows={5}
                                label="Specifications (Label: value, one per line)"
                                value={form.specs}
                                onChange={setField("specs")}
                            />
                        </Grid>
                        <Grid item xs={12}>
                            <Divider sx={{ my: 0.5 }} />
                            <Typography variant="subtitle2" fontWeight={800} sx={{ mt: 1 }}>Images</Typography>
                        </Grid>
                        <Grid item xs={12}>
                            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                                <Box
                                    component="img"
                                    src={form.image}
                                    alt=""
                                    sx={{ width: 96, height: 96, objectFit: "contain", bgcolor: "grey.50", borderRadius: 1, border: "1px solid", borderColor: "divider", p: 0.5 }}
                                />
                                <TextField
                                    fullWidth
                                    label="Main image URL"
                                    value={form.image}
                                    onChange={setField("image")}
                                    helperText="Amazon image URLs are downloaded and re-hosted when you save"
                                />
                                <Button component="label" variant="outlined" startIcon={<UploadIcon />} disabled={uploading} sx={{ flexShrink: 0 }}>
                                    {uploading ? "Uploading…" : "Upload"}
                                    <input hidden type="file" accept="image/*" onChange={(event) => uploadImage(event.target.files?.[0])} />
                                </Button>
                            </Stack>
                        </Grid>
                        <Grid item xs={12}>
                            <TextField
                                fullWidth multiline minRows={3}
                                label="Gallery image URLs (one per line)"
                                value={form.gallery}
                                onChange={setField("gallery")}
                            />
                        </Grid>
                    </Grid>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
                    <Button variant="contained" onClick={save} disabled={saving}>
                        {saving ? "Saving…" : form.id ? "Save Changes" : "Create Pick"}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}

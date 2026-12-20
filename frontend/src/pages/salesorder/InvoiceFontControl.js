import React, { useCallback, useEffect, useRef, useState } from 'react';import {
  Alert, Box, Button, Dialog, DialogContent, DialogTitle, Divider, IconButton,
  Stack, Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import FontDownloadIcon from '@mui/icons-material/FontDownload';
import useApi from '../../hooks/APIHandler';
import { toast } from 'react-toastify';

const ENDPOINT = 'store/admin/invoice-font/';
const ACCEPT = '.ttf,.otf,font/ttf,font/otf';

function FilePicker({ label, hint, file, onChange }) {
  const input = useRef(null);
  // Clearing state after an upload must also clear the native input, or
  // choosing the same file again would not fire a change event.
  useEffect(() => {
    if (!file && input.current) input.current.value = '';
  }, [file]);
  return (
    <Box>
      <Typography variant="body2" fontWeight={700}>{label}</Typography>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.75 }}>
        {hint}
      </Typography>
      <Stack direction="row" spacing={1} alignItems="center">
        <Button size="small" variant="outlined" component="label">
          Choose file
          <input
            ref={input} hidden type="file" accept={ACCEPT}
            onChange={(event) => onChange(event.target.files?.[0] || null)}
          />
        </Button>
        <Typography variant="caption" color={file ? 'text.primary' : 'text.secondary'} noWrap sx={{ maxWidth: 240 }}>
          {file ? file.name : 'No file chosen'}
        </Typography>
      </Stack>
    </Box>
  );
}

/**
 * Uploads the two faces used by every invoice PDF. Stored on the backend
 * singleton (Vercel has no writable filesystem), so the change applies to the
 * next download without a redeploy. Resetting restores the bundled Noto Sans
 * Bengali pair.
 */
function InvoiceFontControl() {
  const { callApi } = useApi();
  const [settings, setSettings] = useState(null);
  const [regular, setRegular] = useState(null);
  const [bold, setBold] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await callApi({ url: ENDPOINT, method: 'GET', silent: true });
    if (res?.status === 200) setSettings(res.data.data || null);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const upload = async () => {
    if (!regular && !bold) {
      toast.info('Choose a regular and/or bold font file first.');
      return;
    }
    const form = new FormData();
    if (regular) form.append('regular', regular);
    if (bold) form.append('bold', bold);
    setBusy(true);
    try {
      const res = await callApi({ url: ENDPOINT, method: 'POST', body: form });
      if (res?.status === 200) {
        setSettings(res.data.data || null);
        setRegular(null);
        setBold(null);
        toast.success('Invoice font saved — new downloads use it.');
      }
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    setBusy(true);
    try {
      const res = await callApi({ url: ENDPOINT, method: 'DELETE' });
      if (res?.status === 200) {
        setSettings(res.data.data || null);
        setRegular(null);
        setBold(null);
        toast.success('Bundled Noto Sans Bengali restored.');
      }
    } finally {
      setBusy(false);
    }
  };

  const usingCustom = !!(settings?.has_regular || settings?.has_bold);

  return (
    <Box>
      <Alert severity="info" sx={{ mb: 2 }}>
        Bengali names, addresses and statuses use this font. Upload a Unicode Bengali
        TTF/OTF (max 4 MB). Without an upload, the bundled Noto Sans Bengali is used.
      </Alert>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Regular: <strong>{settings?.effective_regular || 'Noto Sans Bengali (bundled)'}</strong>
        <br />
        Bold: <strong>{settings?.effective_bold || 'Noto Sans Bengali Bold (bundled)'}</strong>
      </Typography>

      <Stack spacing={1.75}>
        <FilePicker
          label="Regular face" hint="Upload to replace the regular invoice font."
          file={regular} onChange={setRegular}
        />
        <FilePicker
          label="Bold face" hint="Optional — upload a matching bold face." file={bold}
          onChange={setBold}
        />
      </Stack>

      <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
        <Button variant="contained" onClick={upload} disabled={busy || (!regular && !bold)}>
          {busy ? 'Saving…' : 'Upload font'}
        </Button>
        <Button
          variant="outlined" color="warning" onClick={reset}
          disabled={busy || !usingCustom}
        >
          Restore bundled font
        </Button>
      </Stack>

      <Divider sx={{ my: 2 }} />
      <Typography variant="caption" color="text.secondary" display="block">
        The PDF text layer stays selectable and searchable. Files are validated for
        Bengali glyph coverage before they are stored.
      </Typography>
    </Box>
  );
}

export function InvoiceFontButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="small" variant="outlined" startIcon={<FontDownloadIcon />}
        onClick={() => setOpen(true)}
      >
        Invoice font
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ flex: 1 }}>Invoice font</Box>
          <IconButton onClick={() => setOpen(false)} aria-label="Close invoice font settings">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <InvoiceFontControl />
        </DialogContent>
      </Dialog>
    </>
  );
}

export default InvoiceFontControl;

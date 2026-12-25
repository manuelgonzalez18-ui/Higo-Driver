(function () {
    'use strict';
    var API = 'https://higoapp.com/api/driver-application-progress.php';
    var required = ['profile_photo','identity','driver_license','vehicle_registration','rcv','vehicle_photo'];
    var limit = 8*1024*1024;
    var form = document.getElementById('documentsForm');
    if (!form) return;
    var message = document.getElementById('pageMessage');
    var confirm = document.getElementById('confirmAccuracy');
    var finalButton = document.getElementById('submitDocuments');
    var refresh = document.getElementById('refreshDocuments');
    var cards = Array.from(form.querySelectorAll('[data-document]'));
    var progress = document.getElementById('captureProgress');
    var token = new URLSearchParams(location.hash.slice(1)).get('token') || new URLSearchParams(location.search).get('token') || '';
    if (/^[A-Za-z0-9_-]{40,64}$/.test(token) && location.search) {
        // Older emailed links used a query string. Keep reload support while removing the URL query.
        try { history.replaceState(null, '', location.pathname + '#token=' + encodeURIComponent(token)); } catch (_) {}
    }
    var state = Object.create(null), busy = false, ready=false, closed=false;
    function say(type,text) {
        message.className='message show '+type;
        message.textContent=text;
    }
    function validStatus(s) { return s==='pending'||s==='approved'; }
    function render() {
        var done=required.filter(function(k){return validStatus((state[k]||{}).status);}).length;
        document.getElementById('requiredProgress').value=closed?6:done;
        document.getElementById('progressLabel').textContent=closed?'Solicitud enviada para revisión':done+' de 6 recaudos obligatorios recibidos';
        form.hidden=!ready||closed;
        progress.hidden=false;
        cards.forEach(function(card){
            var kind=card.dataset.document, doc=state[kind]||{}, status=doc.status||'missing';
            card.dataset.status=status;
            var input=card.querySelector('input'), button=card.querySelector('button'), line=card.querySelector('.document-state');
            var accepted=validStatus(status);
            line.textContent=status==='approved'?'Aprobado':status==='pending'?'Recibido · pendiente de revisión':status==='rejected'?'Corrección solicitada'+(doc.notes?': '+doc.notes:''):'Pendiente de cargar';
            input.disabled=busy||accepted||closed;
            button.disabled=busy||accepted||closed||!ready;
            button.textContent=status==='rejected'?'Guardar corrección':accepted?'Archivo recibido':'Guardar archivo';
        });
        finalButton.disabled=busy||done!==6||!ready||closed;
        refresh.disabled=busy;
    }
    async function call(mode,extras,timeout) {
        var controller=new AbortController();
        var timer=setTimeout(function(){controller.abort();},timeout||60000);
        try {
            var response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
                referrerPolicy:'no-referrer',body:JSON.stringify(Object.assign({mode:mode,token:token},extras||{})),signal:controller.signal});
            var d=await response.json().catch(function(){return {};});
            if(!response.ok||!d.ok) {
                var e=new Error(d.error||'unavailable'); e.code=d.error||'unavailable'; throw e;
            }
            return d;
        } finally { clearTimeout(timer); }
    }
    function errorText(e) {
        var map={
          invalid_or_expired_token:'Este enlace venció o no está habilitado. Solicita otro enlace desde el seguimiento de tu solicitud.',
          link_busy_or_expired:'Hay una carga en proceso o el enlace venció. Actualiza y vuelve a intentar.',
          invalid_file_size:'El archivo está vacío o supera 8 MB.',
          invalid_file_type:'El formato del archivo no está permitido o la imagen está dañada.',
          confirmation_required:'Confirma que la documentación es auténtica y vigente.',
          missing_required_document:'Completa los seis recaudos obligatorios antes de enviar.',
          rate_limited:'Espera un momento antes de volver a intentar.',
          upload_not_confirmed:'No se pudo confirmar la carga. Actualiza antes de volver a intentarlo. Los archivos ya recibidos se conservan.'
        };
        return map[e.code]||'No pudimos confirmar la operación. Comprueba tu conexión y pulsa Actualizar.';
    }
    async function reload() {
        var value=await call('status',{},15000);
        state=value.documents||{}; ready=true; closed=!!value.closed;
        render();
        if(closed) say('success','Tus recaudos fueron enviados. El equipo Higo los revisará y te notificará el resultado.');
    }
    function encode(file) {
        return new Promise(function(resolve,reject){
            var reader=new FileReader();
            reader.onerror=reject;
            reader.onload=function(){
                var value=String(reader.result||''), i=value.indexOf(',');
                if(i<0) {reject(new Error('unavailable'));return;}
                resolve({name:String(file.name||'documento').slice(0,180),size:file.size,data_base64:value.slice(i+1)});
            };
            reader.readAsDataURL(file);
        });
    }
    async function checkedReload(showErrors) {
        try { await reload(); }
        catch(e) { if(e.code==='invalid_or_expired_token'){ready=false;closed=false;} if(showErrors)say('error',errorText(e)); }
    }
    refresh.addEventListener('click',async function(){
        if(busy)return; busy=true;render();
        try { await reload(); if(!closed)say('success','Estado actualizado. Los recaudos recibidos se conservan.'); }
        catch(e){say('error',errorText(e));} finally {busy=false;render();}
    });
    cards.forEach(function(card){
        card.querySelector('button').addEventListener('click',async function(){
            var kind=card.dataset.document, input=card.querySelector('input'),file=input.files[0];
            if(busy||!ready||closed||validStatus((state[kind]||{}).status))return;
            if(!confirm.checked){say('error','Confirma que los documentos son auténticos y vigentes.');confirm.focus();return;}
            if(!file||file.size<1||file.size>limit){say('error','Selecciona un archivo legible de hasta 8 MB.');return;}
            busy=true;render();say('success','Guardando archivo. Mantén abierta esta página…');
            try{
                await call('save',{document_type:kind,file:await encode(file),confirm_accuracy:true},65000);
                // The response confirms durable metadata. Preserve it if the refresh temporarily fails.
                state[kind]={status:'pending'};
                input.value='';
                await checkedReload(false);
                say('success','Archivo recibido. Puedes continuar o regresar más tarde.');
            } catch(e){
                await checkedReload(false);
                if(validStatus((state[kind]||{}).status)) {input.value='';say('success','El archivo ya está recibido.');}
                else say('error',errorText(e));
            } finally{busy=false;render();}
        });
    });
    form.addEventListener('submit',async function(event){
        event.preventDefault();
        if(busy||!ready||closed||!required.every(function(k){return validStatus((state[k]||{}).status);}))return;
        if(!confirm.checked){say('error','Confirma que los documentos son auténticos y vigentes.');return;}
        busy=true;render();say('success','Enviando expediente para revisión…');
        try {
            await call('finish',{confirm_accuracy:true},65000);closed=true;
            say('success','Documentos enviados para revisión. Todavía no has sido aprobado como conductor.');
        } catch(e){
            await checkedReload(false);
            if(!closed)say('error',errorText(e));
        } finally{busy=false;render();}
    });
    // Refresh always remains available after a network error, even before first success.
    if(!/^[A-Za-z0-9_-]{40,64}$/.test(token)){say('error','Enlace no válido. Solicita otro desde el seguimiento.');return;}
    busy=true;say('success','Consultando los recaudos recibidos…');render();
    checkedReload(true).finally(function(){busy=false;render();progress.hidden=false;if(ready&&!closed)say('success','Carga cada recaudo individualmente. Tu progreso se guarda.');});
})();

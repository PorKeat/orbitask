{{- define "orbitask.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "orbitask.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s" (include "orbitask.name" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "orbitask.labels" -}}
app.kubernetes.io/name: {{ include "orbitask.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: orbitask
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" }}
{{- end -}}

{{- define "orbitask.selectorLabels" -}}
app.kubernetes.io/name: {{ include "orbitask.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "orbitask.image" -}}
{{- printf "%s:%s" .Values.image.repository .Values.image.tag -}}
{{- end -}}

{{- define "orbitask.secretName" -}}
{{- default (printf "%s-secrets" (include "orbitask.fullname" .)) .Values.secret.existingSecret -}}
{{- end -}}

{{- define "orbitask.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "orbitask.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{- define "orbitask.postgresName" -}}
{{- printf "%s-postgres" (include "orbitask.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "orbitask.envFrom" -}}
- configMapRef:
    name: {{ include "orbitask.fullname" . }}-config
- secretRef:
    name: {{ include "orbitask.secretName" . }}
{{- end -}}

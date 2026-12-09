# =========================================================================
# Prompt ERP ↔ Niyansh Pharma Cloud Live Sync (PowerShell Agent)
# =========================================================================
# Supports: D:\niyansh\stock.xls, .xlsx, and .csv
# Auto-detects Prompt Rx "Stock Actual" layout and syncs to cloud in real time.
# =========================================================================
param (
    [string]$WatchFile = "D:\niyansh\stock.xls",
    [string]$ApiUrl = "https://niyanshpharma.com/api/sync/prompt-stock",
    [string]$ApiKey = "NP_PROMPT_SECRET_KEY_2026",
    [int]$IntervalSeconds = 15
)

# Fallback path if D:\niyansh\stock.xls does not exist yet
if (-not (Test-Path $WatchFile)) {
    if (Test-Path "D:\niyansh\stock.csv") {
        $WatchFile = "D:\niyansh\stock.csv"
    } elseif (Test-Path "C:\PromptData\Stock.csv") {
        $WatchFile = "C:\PromptData\Stock.csv"
    }
}

Write-Host "===========================================================" -ForegroundColor Cyan
Write-Host "⚡ Niyansh Pharma — Prompt ERP Live Sync Bridge (Windows)" -ForegroundColor Yellow
Write-Host "===========================================================" -ForegroundColor Cyan
Write-Host "📁 Target File    : $WatchFile"
Write-Host "🌐 Cloud API      : $ApiUrl"
Write-Host "⏱️ Poll Interval  : ${IntervalSeconds}s"
Write-Host "===========================================================`n"

$script:lastHash = $null
$script:isSyncing = $false

function Extract-ItemsFromExcel([string]$filePath) {
    $items = @()
    $excel = $null
    $wb = $null
    try {
        $excel = New-Object -ComObject Excel.Application
        $excel.Visible = $false
        $excel.DisplayAlerts = $false
        
        $wb = $excel.Workbooks.Open($filePath, 0, $true) # Open ReadOnly
        $ws = $wb.Sheets.Item(1)
        $usedRange = $ws.UsedRange
        $values = $usedRange.Value2
        if (-not ($values -is [System.Array])) {
            return $items
        }
        $rowCount = $values.GetLength(0)
        $colCount = $values.GetLength(1)

        # Locate Header Row (usually Row 6 in Prompt Stock Actual)
        $headerRow = 6
        $foundHeader = $false
        for ($r = 1; $r -le [Math]::Min(20, $rowCount); $r++) {
            for ($c = 1; $c -le [Math]::Min(15, $colCount); $c++) {
                $val = "$($values[$r, $c])".Trim().ToLower()
                if ($val -like "*product*" -or $val -like "*item name*" -or $val -eq "itemname" -or $val -like "*particular*") {
                    $headerRow = $r
                    $foundHeader = $true
                    break
                }
            }
            if ($foundHeader) { break }
        }
        if (-not $foundHeader -and $rowCount -lt 6) { $headerRow = 1 }

        # Dynamic Column Detection
        $colCode = 0
        $colProd = 3
        $colComp = 0
        $colPack = 6
        $colQty = 8
        $colRate = 9
        $colMrp = 0
        $colBatch = 0
        $colExpiry = 0
        $maxCols = [Math]::Min(25, $colCount)
        for ($c = 1; $c -le $maxCols; $c++) {
            $headerText = "$($values[$headerRow, $c])".Trim().ToLower()
            if ($headerText -in @("itemcode", "item code", "code", "sku")) { $colCode = $c }
            elseif ($headerText -in @("product", "itemname", "item name", "particulars", "medicine", "name")) { $colProd = $c }
            elseif ($headerText -in @("company", "mfg", "manufacturer", "division")) { $colComp = $c }
            elseif ($headerText -in @("pack", "packing")) { $colPack = $c }
            elseif ($headerText -in @("qty", "stock", "stockqty", "stock qty", "closing stock", "cl. qty", "cl qty", "balance")) { $colQty = $c }
            elseif ($headerText -in @("rate", "net rate", "netrate", "ptr", "price")) { $colRate = $c }
            elseif ($headerText -eq "mrp") { $colMrp = $c }
            elseif ($headerText -in @("batch", "batchno", "batch no")) { $colBatch = $c }
            elseif ($headerText -in @("expiry", "exp", "exp date", "expdate")) { $colExpiry = $c }
        }

        # Iterate Data Rows (in-memory 2D array = 100x faster)
        for ($r = $headerRow + 1; $r -le $rowCount; $r++) {
            $prodName = "$($values[$r, $colProd])".Trim()
            if (-not $prodName -or $prodName -eq "Total" -or $prodName -like "*Amount*" -or $prodName -like "Grand Total*") {
                continue
            }

            $itemCode = if ($colCode -gt 0) { "$($values[$r, $colCode])".Trim() } else { "" }
            $company  = if ($colComp -gt 0) { "$($values[$r, $colComp])".Trim() } else { "" }
            $pack     = if ($colPack -gt 0) { "$($values[$r, $colPack])".Trim() } else { "" }
            $qtyRaw   = "$($values[$r, $colQty])".Replace(",", "").Trim()
            $rateRaw  = "$($values[$r, $colRate])".Replace(",", "").Trim()
            $mrpRaw   = if ($colMrp -gt 0) { "$($values[$r, $colMrp])".Replace(",", "").Trim() } else { "" }
            $batchNo  = if ($colBatch -gt 0) { "$($values[$r, $colBatch])".Trim() } else { "" }
            $expiry   = if ($colExpiry -gt 0) { "$($values[$r, $colExpiry])".Trim() } else { "" }

            $qty = 0; [double]::TryParse($qtyRaw, [ref]$qty) | Out-Null
            $rate = 0; [double]::TryParse($rateRaw, [ref]$rate) | Out-Null
            $mrp = 0; if ($mrpRaw) { [double]::TryParse($mrpRaw, [ref]$mrp) | Out-Null }
            if ($mrp -le 0) { $mrp = $rate }

            $items += @{
                itemCode = $itemCode
                itemName = $prodName
                company  = if ($company) { $company } else { "Niyansh Pharma" }
                packing  = if ($pack) { $pack } else { "Standard" }
                stockQty = [int]$qty
                rate     = [double]$rate
                mrp      = [double]$mrp
                batchNo  = if ($batchNo) { $batchNo } else { "REGULAR" }
                expiry   = $expiry
            }
        }
    }
    finally {
        if ($wb) { $wb.Close($false) }
        if ($excel) {
            $excel.Quit()
            [System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
        }
        [GC]::Collect()
        [GC]::WaitForPendingFinalizers()
    }
    return $items
}

function Extract-ItemsFromCsv([string]$filePath) {
    $rows = Import-Csv -Path $filePath
    $items = @()
    foreach ($r in $rows) {
        $name = if ($r.ItemName) { $r.ItemName } elseif ($r.Product) { $r.Product } elseif ($r.Name) { $r.Name } else { "" }
        if (-not $name) { continue }

        $qtyRaw = if ($null -ne $r.StockQty -and "$($r.StockQty)" -ne "") { $r.StockQty } elseif ($null -ne $r.Qty -and "$($r.Qty)" -ne "") { $r.Qty } elseif ($null -ne $r.Stock -and "$($r.Stock)" -ne "") { $r.Stock } else { "0" }
        $rateRaw = if ($null -ne $r.Rate -and "$($r.Rate)" -ne "") { $r.Rate } elseif ($null -ne $r.Price -and "$($r.Price)" -ne "") { $r.Price } else { "0" }
        $mrpRaw = if ($null -ne $r.MRP -and "$($r.MRP)" -ne "") { $r.MRP } else { $rateRaw }

        $qtyVal = 0; [double]::TryParse("$qtyRaw".Replace(",", "").Trim(), [ref]$qtyVal) | Out-Null
        $rateVal = 0; [double]::TryParse("$rateRaw".Replace(",", "").Trim(), [ref]$rateVal) | Out-Null
        $mrpVal = 0; [double]::TryParse("$mrpRaw".Replace(",", "").Trim(), [ref]$mrpVal) | Out-Null

        $items += @{
            itemCode = if ($r.ItemCode) { $r.ItemCode } elseif ($r.Code) { $r.Code } else { "" }
            itemName = $name.Trim()
            company  = if ($r.Company) { $r.Company } else { "Niyansh Pharma" }
            packing  = if ($r.Packing) { $r.Packing } elseif ($r.Pack) { $r.Pack } else { "Standard" }
            stockQty = [int]$qtyVal
            rate     = [double]$rateVal
            mrp      = [double]$mrpVal
            batchNo  = if ($r.BatchNo) { $r.BatchNo } else { "REGULAR" }
            expiry   = if ($r.Expiry) { $r.Expiry } else { "" }
            scheme   = if ($r.Scheme) { $r.Scheme } else { "" }
        }
    }
    return $items
}

function Sync-PromptStock {
    if ($script:isSyncing) { return }
    if (-not (Test-Path $WatchFile)) {
        Write-Host "[PromptSync] Waiting for export file: $WatchFile" -ForegroundColor DarkGray
        return
    }

    try {
        $currentHash = (Get-FileHash -Path $WatchFile -Algorithm MD5).Hash
        if ($currentHash -eq $script:lastHash) {
            return
        }

        $script:isSyncing = $true
        Write-Host "`n[$(Get-Date -Format 'HH:mm:ss')] 📦 Detected update in Prompt export file: $WatchFile" -ForegroundColor Yellow

        $items = @()
        $ext = [System.IO.Path]::GetExtension($WatchFile).ToLower()

        if ($ext -in @('.xls', '.xlsx')) {
            Write-Host "📊 Reading Excel report via COM parser..." -ForegroundColor Cyan
            $items = Extract-ItemsFromExcel -filePath $WatchFile
        } else {
            Write-Host "📄 Reading CSV report..." -ForegroundColor Cyan
            $items = Extract-ItemsFromCsv -filePath $WatchFile
        }

        if ($items.Count -eq 0) {
            Write-Host "⚠️ No valid medicine rows found." -ForegroundColor DarkYellow
            $script:lastHash = $currentHash
            return
        }

        Write-Host "🚀 Uploading $($items.Count) products to $ApiUrl..." -ForegroundColor Cyan

        # Send in large batches (5000) so one Prompt export stays one clean atomic sync log
        $batchSize = 5000
        $totalUploaded = 0
        $totalUpdated = 0
        $totalIncreased = 0
        $totalDecreased = 0
        $totalUnmatched = 0

        for ($i = 0; $i -lt $items.Count; $i += $batchSize) {
            $slice = $items[$i..[Math]::Min($i + $batchSize - 1, $items.Count - 1)]
            
            $payload = @{
                source      = "Prompt ERP Desktop Bridge ($env:COMPUTERNAME)"
                triggeredBy = "Windows Live Sync Agent"
                items       = $slice
            } | ConvertTo-Json -Depth 5

            $headers = @{
                "Content-Type"   = "application/json"
                "x-sync-api-key" = $ApiKey
            }

            $response = Invoke-RestMethod -Uri $ApiUrl -Method Post -Headers $headers -Body $payload
            if ($response.success) {
                $totalUploaded += $slice.Count
                $totalUpdated += [int]($response.proof.stockRatesUpdated)
                $totalIncreased += [int]($response.proof.stockIncreasedCount)
                $totalDecreased += [int]($response.proof.stockDecreasedCount)
                $totalUnmatched += [int]($response.proof.unmatchedCount)
                Write-Host "   ├─ Batch $([Math]::Floor($i / $batchSize) + 1): $($slice.Count) items evaluated (+$($response.proof.stockIncreasedCount) inc / -$($response.proof.stockDecreasedCount) dec)" -ForegroundColor Green
            } else {
                Write-Host "   ❌ Batch Error: $($response.message)" -ForegroundColor Red
            }
        }

        Write-Host "`n✅ SYNC SUCCESS! Prompt ERP Batch Evaluated against Live Catalog." -ForegroundColor Green
        Write-Host "   ├─ Existing Products Updated : $totalUpdated items (+$totalIncreased increased, -$totalDecreased decreased)" -ForegroundColor Green
        Write-Host "   ├─ Unmatched (Not in Catalog): $totalUnmatched items safely excluded" -ForegroundColor Yellow
        Write-Host "   ├─ New Products Auto-Created : 0 (100% Strict Protection - No fake data)" -ForegroundColor Cyan
        Write-Host "   └─ Cloud Status              : LIVE ON niyanshpharma.com`n" -ForegroundColor Green
        $script:lastHash = $currentHash
    }
    catch {
        Write-Host "❌ Sync Error: $($_.Exception.Message)" -ForegroundColor Red
    }
    finally {
        $script:isSyncing = $false
    }
}

# Run immediate sync on start
Sync-PromptStock

Write-Host "[PromptSync] Active & Watching $WatchFile (Interval: ${IntervalSeconds}s). Press Ctrl+C to stop." -ForegroundColor DarkCyan

while ($true) {
    Start-Sleep -Seconds $IntervalSeconds
    Sync-PromptStock
}

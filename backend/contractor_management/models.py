from django.db import models
from django.contrib.auth.models import User


class ContractorSite(models.Model):
    """Operating job site or fabrication yard managed by contractor."""
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='contractor_sites')
    site_code = models.CharField(max_length=50, blank=True, db_index=True)
    name = models.CharField(max_length=255)
    city = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=50, default='Active')
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['id']
        verbose_name = 'Contractor Site'
        verbose_name_plural = 'Contractor Sites'

    def __str__(self):
        return f"{self.site_code or self.id} — {self.name}"


class ContractorProject(models.Model):
    """Coating contractor project with target area and live progress tracking."""
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='contractor_projects')
    project_code = models.CharField(max_length=50, blank=True, db_index=True)
    code = models.CharField(max_length=80, db_index=True)
    name = models.CharField(max_length=255)
    client = models.CharField(max_length=255, blank=True)
    site_name = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=50, default='Active')
    start_date = models.CharField(max_length=30, blank=True)
    target_end_date = models.CharField(max_length=30, blank=True)
    total_area = models.FloatField(default=0.0)
    completed_prep = models.FloatField(default=0.0)
    completed_coat = models.FloatField(default=0.0)
    active_dpr = models.BooleanField(default=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at', '-id']
        verbose_name = 'Contractor Project'
        verbose_name_plural = 'Contractor Projects'

    def __str__(self):
        return f"[{self.code}] {self.name}"


class ContractorEmployee(models.Model):
    """Site workforce member with daily wage, monthly CTC, and qualification."""
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='contractor_employees')
    emp_code = models.CharField(max_length=50, blank=True, db_index=True)
    name = models.CharField(max_length=255)
    role = models.CharField(max_length=120, default='Blaster / Operator')
    site_name = models.CharField(max_length=255, blank=True)
    daily_wage = models.FloatField(default=0.0)
    monthly_ctc = models.FloatField(default=0.0)
    status = models.CharField(max_length=60, default='Active')
    qualification = models.CharField(max_length=255, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-id']
        verbose_name = 'Contractor Workforce Member'
        verbose_name_plural = 'Contractor Workforce Members'

    def __str__(self):
        return f"{self.name} ({self.role})"


class ContractorAsset(models.Model):
    """Blasting/painting machinery & equipment asset register."""
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='contractor_assets')
    asset_code = models.CharField(max_length=50, blank=True, db_index=True)
    name = models.CharField(max_length=255)
    category = models.CharField(max_length=120, blank=True)
    serial_no = models.CharField(max_length=120, blank=True)
    site_name = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=60, default='Operational')
    last_service = models.CharField(max_length=30, blank=True)
    next_service = models.CharField(max_length=30, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-id']
        verbose_name = 'Contractor Asset'
        verbose_name_plural = 'Contractor Assets'

    def __str__(self):
        return f"{self.name} ({self.serial_no})"


class ContractorConsumable(models.Model):
    """Abrasive media, paints, thinners, and consumables inventory."""
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='contractor_consumables')
    item_code = models.CharField(max_length=50, blank=True, db_index=True)
    name = models.CharField(max_length=255)
    item_type = models.CharField(max_length=100, default='Abrasive')
    unit = models.CharField(max_length=40, default='MT')
    current_stock = models.FloatField(default=0.0)
    threshold = models.FloatField(default=10.0)
    site_name = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=60, default='Sufficient')
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-id']
        verbose_name = 'Contractor Consumable'
        verbose_name_plural = 'Contractor Consumables'

    def __str__(self):
        return f"{self.name} ({self.current_stock} {self.unit})"


class ContractorDailyLog(models.Model):
    """Daily progress report (DPR) and site operational audit log."""
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='contractor_daily_logs')
    log_code = models.CharField(max_length=50, blank=True, db_index=True)
    log_date = models.CharField(max_length=30, blank=True)
    action = models.CharField(max_length=150)
    details = models.TextField(blank=True)
    site_name = models.CharField(max_length=255, blank=True)
    log_type = models.CharField(max_length=50, default='progress')  # progress, transfer, stock, system
    project = models.ForeignKey(ContractorProject, on_delete=models.SET_NULL, null=True, blank=True, related_name='daily_logs')
    prep_area = models.FloatField(default=0.0)
    coat_area = models.FloatField(default=0.0)
    hours = models.FloatField(default=0.0)
    manpower = models.IntegerField(default=0)
    notes = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-log_date', '-id']
        verbose_name = 'Contractor Daily Log'
        verbose_name_plural = 'Contractor Daily Logs'

    def __str__(self):
        return f"[{self.log_date}] {self.action} — {self.site_name}"


class ContractorStockTransaction(models.Model):
    """Material inward, outward, and inter-site transfer ledger."""
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='contractor_stock_transactions')
    tx_code = models.CharField(max_length=50, blank=True, db_index=True)
    item_name = models.CharField(max_length=255)
    transaction_type = models.CharField(max_length=50, default='Inward')
    quantity = models.FloatField(default=0.0)
    unit = models.CharField(max_length=40, default='MT')
    client_ref = models.CharField(max_length=255, blank=True)
    site_name = models.CharField(max_length=255, blank=True)
    note = models.CharField(max_length=255, blank=True)
    date_label = models.CharField(max_length=50, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-id']
        verbose_name = 'Contractor Stock Transaction'
        verbose_name_plural = 'Contractor Stock Transactions'

    def __str__(self):
        return f"[{self.transaction_type}] {self.item_name} ({self.quantity} {self.unit})"
